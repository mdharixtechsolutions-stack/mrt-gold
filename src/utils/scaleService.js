/**
 * Electronic Jewellery Weighing Scale Integration Service for MRT Gold
 * Supports Web Serial API (Direct COM/USB), Local Scale Bridge (HTTP), and Manual Mode
 */

export const SCALE_PRESET_WEIGHTS = [
  { label: 'Ring (4.250g)', value: 4.250 },
  { label: 'Coin / Sovereign (8.000g)', value: 8.000 },
  { label: 'Earrings (12.450g)', value: 12.450 },
  { label: 'Bangle Pair (24.500g)', value: 24.500 },
  { label: 'Chain / Necklace (38.750g)', value: 38.750 },
  { label: 'Heavy Haram (64.200g)', value: 64.200 }
];

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.serial);
}

/**
 * Extracts numeric gram reading and stability from common jewellery scale ASCII streams
 * (Sartorius, Mettler Toledo, Essae, Phoenix, Contech, Ohaus, CAS, etc.)
 */
export function parseScaleData(rawString) {
  if (!rawString || typeof rawString !== 'string') {
    return { weight: 0.000, isStable: true, raw: '' };
  }

  const clean = rawString.trim();
  // Check for common stability indicators
  const isUnstable = /\b(US|DYN|UNSTABLE|\?)\b/i.test(clean);
  const isStable = !isUnstable;

  // Extract decimal number
  const match = clean.match(/([+-]?\s*\d+(?:\.\d+)?)/);
  if (!match) {
    return { weight: 0.000, isStable, raw: clean };
  }

  const numStr = match[1].replace(/\s+/g, '');
  const parsed = parseFloat(numStr);
  const weight = Number.isFinite(parsed) ? Math.max(0, Number(parsed.toFixed(3))) : 0.000;

  return {
    weight,
    isStable,
    raw: clean
  };
}

class WeighingScaleController {
  constructor() {
    this.port = null;
    this.reader = null;
    this.keepReading = false;
    this.status = 'disconnected'; // 'disconnected' | 'connecting' | 'connected' | 'error' | 'manual'
    this.currentWeight = 0.000;
    this.isStable = true;
    this.tareOffset = 0.000;
    this.subscribers = new Set();
    this.statusSubscribers = new Set();
    this.scaleModel = 'Precision Jewellery Scale (0.001g)';
    this.connectionType = 'manual'; // 'web_serial' | 'bridge' | 'simulated' | 'manual'
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  subscribeStatus(callback) {
    this.statusSubscribers.add(callback);
    return () => this.statusSubscribers.delete(callback);
  }

  notifyWeight(reading) {
    this.currentWeight = reading.weight;
    this.isStable = reading.isStable;
    const effectiveWeight = Math.max(0, Number((reading.weight - this.tareOffset).toFixed(3)));
    const payload = {
      ...reading,
      weight: effectiveWeight,
      grossRaw: reading.weight,
      tareOffset: this.tareOffset,
      scaleModel: this.scaleModel,
      connectionType: this.connectionType
    };
    this.subscribers.forEach((cb) => {
      try { cb(payload); } catch {}
    });
  }

  notifyStatus(status, message = '') {
    this.status = status;
    this.statusSubscribers.forEach((cb) => {
      try { cb({ status, message, connectionType: this.connectionType, scaleModel: this.scaleModel }); } catch {}
    });
  }

  tare() {
    this.tareOffset = this.currentWeight;
    this.notifyWeight({ weight: this.currentWeight, isStable: true, raw: 'TARE' });
  }

  zeroTare() {
    this.tareOffset = 0.000;
    this.notifyWeight({ weight: this.currentWeight, isStable: true, raw: 'ZERO' });
  }

  async connectWebSerial(options = {}) {
    if (!isWebSerialSupported()) {
      this.notifyStatus('error', 'Web Serial API is not supported in this browser. Use Chrome/Edge or configure Scale Bridge.');
      return false;
    }

    try {
      this.notifyStatus('connecting', 'Requesting serial port authorization...');
      const port = await navigator.serial.requestPort();
      const baudRate = Number(options.baud_rate || 9600);
      const dataBits = Number(options.data_bits || 8);
      const stopBits = Number(options.stop_bits || 1);
      const parity = options.parity || 'none';

      await port.open({ baudRate, dataBits, stopBits, parity });
      this.port = port;
      this.keepReading = true;
      this.connectionType = 'web_serial';
      this.scaleModel = options.model_name || 'USB/Serial Jewellery Scale (0.001g)';
      this.notifyStatus('connected', `Scale connected via Web Serial (${baudRate} baud).`);

      this.startSerialReaderLoop();
      return true;
    } catch (err) {
      if (err.name === 'NotFoundError') {
        this.notifyStatus('disconnected', 'No serial port was selected.');
      } else {
        this.notifyStatus('error', `Serial scale error: ${err.message || 'Failed to open port'}`);
      }
      return false;
    }
  }

  async startSerialReaderLoop() {
    let lineBuffer = '';
    const textDecoder = new TextDecoderStream();

    try {
      const readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      this.reader = reader;

      while (this.keepReading) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          lineBuffer += value;
          const lines = lineBuffer.split(/[\r\n]+/);
          if (lines.length > 1) {
            lineBuffer = lines.pop(); // keep last partial segment
            for (const line of lines) {
              const clean = line.trim();
              if (clean) {
                const parsed = parseScaleData(clean);
                if (parsed.weight > 0 || parsed.raw) {
                  this.notifyWeight(parsed);
                }
              }
            }
          }
        }
      }
      reader.releaseLock();
    } catch (err) {
      if (this.keepReading) {
        this.notifyStatus('error', `Scale stream error: ${err.message}`);
      }
    } finally {
      this.disconnect();
    }
  }

  async disconnect() {
    this.keepReading = false;
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {}
      this.reader = null;
    }
    if (this.port) {
      try {
        await this.port.close();
      } catch {}
      this.port = null;
    }
    this.connectionType = 'manual';
    this.notifyStatus('disconnected', 'Scale disconnected. Switched to manual mode.');
  }

  simulateWeight(weightGrams) {
    const w = Math.max(0, Number(weightGrams) || 0);
    this.connectionType = 'simulated';
    this.scaleModel = 'Electronic Precision Scale Simulator';
    this.notifyStatus('connected', `Live reading from scale simulator (${w.toFixed(3)}g)`);
    this.notifyWeight({
      weight: w,
      isStable: true,
      raw: `SIM: ${w.toFixed(3)}g`
    });
  }

  setManualMode() {
    if (this.port) {
      this.disconnect();
    }
    this.connectionType = 'manual';
    this.notifyStatus('manual', 'Manual weight entry mode active.');
  }
}

export const scaleController = new WeighingScaleController();
