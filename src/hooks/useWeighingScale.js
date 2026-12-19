import { useState, useEffect, useCallback } from 'react';
import { scaleController, isWebSerialSupported, SCALE_PRESET_WEIGHTS } from '../utils/scaleService.js';
import { api } from '../services/api.js';

export function useWeighingScale(config = {}) {
  const [liveWeight, setLiveWeight] = useState(0.000);
  const [isStable, setIsStable] = useState(true);
  const [status, setStatus] = useState(scaleController.status);
  const [statusMessage, setStatusMessage] = useState('');
  const [connectionType, setConnectionType] = useState(scaleController.connectionType);
  const [scaleModel, setScaleModel] = useState(config.model_name || scaleController.scaleModel);
  const [tareOffset, setTareOffset] = useState(0.000);

  useEffect(() => {
    const unsubWeight = scaleController.subscribe((reading) => {
      setLiveWeight(reading.weight);
      setIsStable(reading.isStable);
      setTareOffset(reading.tareOffset || 0);
      if (reading.scaleModel) setScaleModel(reading.scaleModel);
      if (reading.connectionType) setConnectionType(reading.connectionType);
    });

    const unsubStatus = scaleController.subscribeStatus(({ status: newStatus, message, connectionType: newConnType, scaleModel: newModel }) => {
      setStatus(newStatus);
      setStatusMessage(message || '');
      if (newConnType) setConnectionType(newConnType);
      if (newModel) setScaleModel(newModel);
    });

    return () => {
      unsubWeight();
      unsubStatus();
    };
  }, []);

  const connectSerial = useCallback(async (customOpts = {}) => {
    return await scaleController.connectWebSerial({
      baud_rate: customOpts.baud_rate || config.baud_rate || 9600,
      data_bits: customOpts.data_bits || config.data_bits || 8,
      stop_bits: customOpts.stop_bits || config.stop_bits || 1,
      parity: customOpts.parity || config.parity || 'none',
      model_name: customOpts.model_name || config.model_name || 'USB/Serial Jewellery Scale'
    });
  }, [config]);

  const fetchBridgeReading = useCallback(async (customBridgeUrl) => {
    const targetUrl = customBridgeUrl || config.bridge_url;
    try {
      scaleController.notifyStatus('connecting', 'Polling scale bridge...');
      let data = null;

      if (targetUrl && targetUrl.startsWith('http') && !targetUrl.includes('/api/scale/live')) {
        try {
          const resp = await fetch(targetUrl, { signal: AbortSignal.timeout(3000) });
          if (resp.ok) data = await resp.json();
        } catch {
          // Fallback to internal scale backend endpoint
          data = await api.getScaleLive();
        }
      } else {
        data = await api.getScaleLive();
      }

      if (data && typeof data.weight === 'number') {
        scaleController.connectionType = 'bridge';
        scaleController.scaleModel = data.scale_model || config.model_name || 'Local Scale Bridge';
        scaleController.notifyStatus('connected', `Live reading from Scale Bridge: ${data.weight.toFixed(3)}g`);
        scaleController.notifyWeight({
          weight: data.weight,
          isStable: data.is_stable !== false,
          raw: `BRIDGE: ${data.weight.toFixed(3)}g`
        });
        return data.weight;
      }
      throw new Error('Invalid bridge response');
    } catch (err) {
      scaleController.notifyStatus('error', `Scale bridge unreachable: ${err.message}. Switch to manual mode.`);
      return null;
    }
  }, [config]);

  const simulateWeight = useCallback((grams) => {
    scaleController.simulateWeight(grams);
  }, []);

  const tare = useCallback(() => {
    scaleController.tare();
  }, []);

  const zeroTare = useCallback(() => {
    scaleController.zeroTare();
  }, []);

  const disconnect = useCallback(() => {
    scaleController.disconnect();
  }, []);

  const setManualMode = useCallback(() => {
    scaleController.setManualMode();
  }, []);

  return {
    liveWeight,
    isStable,
    status,
    statusMessage,
    connectionType,
    scaleModel,
    tareOffset,
    connectSerial,
    fetchBridgeReading,
    simulateWeight,
    tare,
    zeroTare,
    disconnect,
    setManualMode,
    isWebSerialSupported: isWebSerialSupported(),
    presetWeights: SCALE_PRESET_WEIGHTS
  };
}

export default useWeighingScale;
