export interface Connection {
  send(message: unknown): void;
  close(): void;
}

const RETRY_MS = 1000;

/** Opens a connection to the local server, and opens it again whenever it is lost. */
export function connect<Message>(
  path: string,
  onMessage: (message: Message) => void,
  onConnected: (connected: boolean) => void = () => {},
): Connection {
  let socket: WebSocket;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const open = () => {
    socket = new WebSocket(new URL(path, location.href.replace(/^http/, 'ws')));
    socket.onopen = () => onConnected(true);
    socket.onmessage = ({ data }) => {
      if (!closed) onMessage(JSON.parse(data as string) as Message);
    };
    socket.onclose = () => {
      if (closed) return;
      onConnected(false);
      retry = setTimeout(open, RETRY_MS);
    };
  };
  open();
  return {
    send: (message) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      socket.close();
    },
  };
}
