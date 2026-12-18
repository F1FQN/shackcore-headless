/* Taper AudioWorklet CW : transmet des blocs mono au décodeur de la page. */
class CwTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Float32Array(1024);
    this._len = 0;
    this._enabled = true;
    this.port.onmessage = (event) => {
      if (event.data && event.data.type === 'enabled') this._enabled = !!event.data.value;
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!this._enabled || !input || !input.length) return true;
    const left = input[0];
    const right = input.length > 1 ? input[1] : null;
    for (let i = 0; i < left.length; i++) {
      // Le CODEC USB peut être stéréo ; on additionne les deux canaux
      // pour ne jamais dépendre de celui qui porte le signal.
      this._buffer[this._len++] = right ? (left[i] + right[i]) * 0.5 : left[i];
      if (this._len >= this._buffer.length) {
        const chunk = this._buffer.slice(0);
        this.port.postMessage(chunk, [chunk.buffer]);
        this._len = 0;
      }
    }
    return true;
  }
}

registerProcessor('cw-tap', CwTapProcessor);
