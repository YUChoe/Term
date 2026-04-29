declare module 'zmodem.js/src/zmodem_browser' {
  class Sentry {
    constructor(opts: {
      to_terminal: (octets: number[]) => void
      sender: (octets: number[]) => void
      on_detect: (detection: Detection) => void
      on_retract: () => void
    })
    consume(data: ArrayLike<number>): void
  }

  interface Detection {
    confirm(): Promise<Session>
  }

  interface Session {
    type: 'send' | 'receive'
    on(event: 'offer', cb: (transfer: Transfer) => void): void
    start(): Promise<void>
    close(): Promise<void>
    abort(): void
  }

  interface Transfer {
    get_details(): { name: string; size: number }
    accept(opts?: { on_input?: (payload: Uint8Array) => void }): Promise<Uint8Array[]>
    skip(): void
  }

  namespace Browser {
    function send_files(
      session: Session,
      files: FileList | File[],
      opts?: { on_progress?: (offset: number, file: File) => void }
    ): Promise<void>
  }

  const Sentry: new (opts: ConstructorParameters<typeof Sentry>[0]) => Sentry
  export { Sentry, Browser }
}
