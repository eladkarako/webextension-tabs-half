<h3><img width="48" src="src/icons/48.png" /> tabs-half</h3>

move half the tabs to another new window.  
helps with windows that have a lot of tabs.  
they will keep their original order.  

optionally, you can use it with https://github.com/eladkarako/webextension-tabs-sort-unique  
which will first move all the tabs to a single window and unique (de-duplicate) then sort them by URL.

<img src="screenshot1.png" />  

note:  
to prevent activation of tabs by mistake every window that had tabs moved from and to  
will first create a new empty tab (`"about:blank"`) at the very start (position zero, for left-to-right languages browsers that's the left-most tab),  
then set this empty tab to be (and kept) active, and only then move all the tabs away/to.  

note:  
the action is preformed for all existing windows (except those with only one tab opened),  
so you'll get half the amount of tabs in every window, and another new windows.  
you can repeat the process again and again (well.. until you'll get a window with one tab).

<hr/>

- web-extension uses `tabs` permission for managing windows and tabs.
- zero configuration, click icon to split all windows in half.
- web-extension works offline, is not collecting any data, nor analytics.
- free and open-source (MIT).

<hr/>

feel free to open a bug or ask a question.

<hr/>

https://paypal.me/31adkarak0

<hr />
<br />
