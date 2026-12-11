"use strict";

import { api } from './modules/chrome_api.js';


const startup_handler = async ()=>{};
api.runtime.onStartup.addListener(startup_handler);
api.runtime.onInstalled.addListener(startup_handler);


const add_empty_tab = async (window_id)=>{
  const empty_tab = await api.tabs.create({active:true, index:0, url:"about:blank", windowId:window_id});
  await api.tabs.update(empty_tab.id, {active:true});
  return empty_tab;
};


const empty_tabs_at_start = (tabs)=>{
  const empty_tabs = [];

  for(let i = 0; i < tabs.length; i+=1){
    if((tabs[i].url || "") !== "about:blank") break;
    empty_tabs.push(tabs[i]);
  }

  return empty_tabs;
};


const collapse_empty_tabs = async (empty_tabs)=>{
  if(empty_tabs.length < 2) return;

  await api.tabs.update(empty_tabs[0].id, {active:true});
  await Promise.allSettled(
    empty_tabs.slice(1).map(tab => api.tabs.remove(tab.id))
  );
};


const create_target_window = async ()=>{
  const target_window = await api.windows.create({focused:false, type:api.windows.CreateType.NORMAL, state:api.windows.WindowState.NORMAL, height:500, width:800, top:10, left:10, url:"about:blank"}); //new window already created with one "about:blank" tab.
  const t0            = (await api.tabs.query({windowId:target_window.id})).pop();
  await api.tabs.update(t0.id, {active:true});
  return {target_window, t0};
};


const split_window = async (w, tabs, empty_tab)=>{
  const split_at     = Math.ceil(tabs.length / 2); //keep the first half (rounded up) in the old window.
  const tabs_to_move = tabs.slice(split_at);       //move the second half (rounded down) to the new window.
  let source_empty_tab = empty_tab;

  if(source_empty_tab){
    try{
      await api.tabs.update(source_empty_tab.id, {active:true}); //move the active tab focus to the empty tab before moving anything, so the moved tabs never become active.
    }catch(err){
      source_empty_tab = await add_empty_tab(w.id);
    }
  }else{
    source_empty_tab = await add_empty_tab(w.id);
  }

  const target           = await create_target_window();
  const target_window    = target.target_window;
  const target_empty_tab = target.t0;

  tabs_to_move.forEach(tab=>{
    tab.__original_index_before_move = tab.index; //the tab's own index changes when it is moved, so record the original index before moving.
  });


  //------------------------------------------------------------------------------------------------ move the second half to the new window in parallel. the empty tab is active in both windows and is kept at index 0.
  await Promise.allSettled(
    tabs_to_move.map(tab => api.tabs.move(tab.id, {index:-1, windowId:target_window.id}))
  );
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ restore the original order of the moved tabs, using the index that was recorded before the move. no reliance on the order of promise.allsettled.
  tabs_to_move.sort((a, b)=>{
    if(a.__original_index_before_move > b.__original_index_before_move) return 1;
    if(a.__original_index_before_move < b.__original_index_before_move) return -1;
    return 0;
  });
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ re-organise the moved tabs in the target window, one by one, starting from index 1, as I want to preserve the index 0 for the active empty tab. the tabs were moved in parallel so their order is not guaranteed - this restores their original order using tabs_to_move, which already holds the tab id and its original index from before the parallel move. since the action might fail, as would the previous promise.allsettled might failed mostly due to a tab not exist anymore, the "next in-line" index will be updated after each successful state, so if the 'move' (re-order) failed, the next in line will use the same index... this is a cheap alternative instead of query to see if the result of an id gives an actual tab.
  let actual_placement_in_target_window = 1;
  for(let i = 0; i < tabs_to_move.length; i+=1){
    try{
      await api.tabs.move(tabs_to_move[i].id, {index:actual_placement_in_target_window, windowId:target_window.id}); //first tab at index 0 is the active empty one.
      actual_placement_in_target_window+=1;
    }catch(err){}
  }

  tabs_to_move.forEach(tab=>{
    tab.__original_index_before_move = undefined; //clean up the temporary attribute.
  });
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ bonus. as all moved tabs are not active (the empty tab in the target window IS), you can safely remove them from RAM. a tab will became active once a user would click on it.
  await Promise.allSettled(
    tabs_to_move.map(tab => api.tabs.discard(tab.id))
  );
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ keep the empty tab active in both windows, and leave both windows open.
  await Promise.allSettled([
    api.tabs.update(source_empty_tab.id, {active:true}),
    api.tabs.update(target_empty_tab.id, {active:true})
  ]);
  //------------------------------------------------------------------------------------------------
};


const click_handler = async ()=>{
  try {
    await api.action.disable();
  }catch(err){}

  const windows_all = await api.windows.getAll({});
  const tabs_all    = await api.tabs.query({});

  //------------------------------------------------------------------------------------------------ group the tabs by their window, and sort each group by the original tab index, so the first half stays in place and the moved half can be restored to its original order.
  const tabs_by_window = {};
  tabs_all.forEach(tab=>{
    if(!tabs_by_window[tab.windowId]){ tabs_by_window[tab.windowId] = []; }
    tabs_by_window[tab.windowId].push(tab);
  });
  Object.keys(tabs_by_window).forEach(window_id=>{
    tabs_by_window[window_id].sort((a, b)=>{
      if(a.index > b.index) return 1;
      if(a.index < b.index) return -1;
      return 0;
    });
  });
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ record the leading empty tabs and the real tabs of each window. only the real tabs take part in the split, so repeated clicks do not move empty tabs around.
  const windows_data = windows_all.map(w=>{
    const tabs       = tabs_by_window[w.id] || [];
    const empty_tabs = empty_tabs_at_start(tabs);
    const tabs_real  = tabs.slice(empty_tabs.length);
    return {w, empty_tabs, tabs_real};
  });
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ collapse more than one empty tab at the start of every window, so repeated clicks do not pile them up. keep one empty tab, and keep it active.
  await Promise.allSettled(
    windows_data.map(data => collapse_empty_tabs(data.empty_tabs))
  );
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ every window with more than one real tab is split. windows with a single tab are left untouched.
  const windows_to_split = windows_data.filter(data => (data.tabs_real.length > 1));
  //------------------------------------------------------------------------------------------------


  //------------------------------------------------------------------------------------------------ split all windows in parallel.
  await Promise.allSettled(
    windows_to_split.map(data => split_window(data.w, data.tabs_real, data.empty_tabs[0]))
  );
  //------------------------------------------------------------------------------------------------

  await api.action.enable(); //re-enable the button since job is done.
};

api.action.onClicked.addListener(click_handler);
