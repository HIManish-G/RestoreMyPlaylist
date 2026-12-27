// Extra browser-specific APIs that aren't in the shared base type
interface CrossBrowserExtras {
  sidePanel?: {
    setPanelBehavior: (options: {
      openPanelOnActionClick: boolean;
    }) => Promise<void>;
  };
  sidebarAction?: {
    toggle: () => Promise<void>;
  };
  browserAction?: {
    onClicked: { addListener: (cb: () => void) => void };
  };
}

export default defineBackground(() => {
  const api = browser as unknown as CrossBrowserExtras;

  // Chrome / Edge: clicking the toolbar icon opens the Side Panel
  api.sidePanel
    ?.setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});

  // Firefox / Zen: MV2 uses browserAction, MV3 uses action
  const actionApi = browser.action ?? api.browserAction;
  actionApi?.onClicked.addListener(() => {
    api.sidebarAction?.toggle().catch(() => {});
  });
});