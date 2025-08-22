declare function acquireVsCodeApi(): {
  postMessage(msg: any): void;
  getState(): any;
  setState(state: any): void;
};

interface Window {
  __JOURNAL_DATA__: any;
}

export {};
