"use strict";

const wrap = (apiNamespace, method, ...args) => {
  return new Promise((resolve, reject) => {
    const callback = (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(result);
      }
    };

    apiNamespace[method].apply(apiNamespace, [...args, callback]);
  });
};

const api = {};

for (const nsKey in chrome) {
  const ns = chrome[nsKey];
  if (typeof ns !== 'object' || ns === null) continue;

  api[nsKey] = {};

  for (const memberKey in ns) {
    const member = ns[memberKey];

    if (typeof member === 'function') {
      api[nsKey][memberKey] = (...args) => wrap(ns, memberKey, ...args);
    } else {
      api[nsKey][memberKey] = member;
    }
  }
}

export { api };
