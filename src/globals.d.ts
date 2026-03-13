interface ChromeTab {
  id?: number;
  url?: string;
}

type ChromeMessageListener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response?: unknown) => void
) => boolean | void;

declare const chrome: {
  runtime: {
    onMessage: {
      addListener(listener: ChromeMessageListener): void;
    };
  };
  tabs: {
    query(queryInfo: { active?: boolean; currentWindow?: boolean }): Promise<ChromeTab[]>;
    sendMessage<T = unknown>(tabId: number, message: unknown): Promise<T>;
  };
  storage: {
    local: {
      get<T = Record<string, unknown>>(
        keys?: string | string[] | Record<string, unknown>
      ): Promise<T>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
};
