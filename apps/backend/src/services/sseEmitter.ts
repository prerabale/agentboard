import { EventEmitter } from 'events';

class _SSEEmitter extends EventEmitter {
  private static _instance: _SSEEmitter;

  private constructor() {
    super();
    this.setMaxListeners(1000);
  }

  static getInstance(): _SSEEmitter {
    if (!_SSEEmitter._instance) {
      _SSEEmitter._instance = new _SSEEmitter();
    }
    return _SSEEmitter._instance;
  }
}

export const SSEEmitter = _SSEEmitter.getInstance();
