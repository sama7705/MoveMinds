import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { API_URL } from '../config';
import { readRaw, writeJSON } from '../lib/storage';
import { useStoreSelector } from '../gesture/store';
import { BluetoothController, type BtSnapshot } from './BluetoothController';
import { ComputerBluetoothAdapter } from './computerBluetooth';
import { DemoBluetoothAdapter } from './demoBluetooth';
import { EMPTY_STORE, parseStore, STORE_KEY } from './players';
import { WebBluetoothAdapter } from './webBluetooth';

const BluetoothContext = createContext<BluetoothController | null>(null);

export function BluetoothProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(
    () =>
      new BluetoothController({
        web: new WebBluetoothAdapter(),
        demo: new DemoBluetoothAdapter(),
        computer: new ComputerBluetoothAdapter(API_URL),
        load: () => parseStore(readRaw('local', STORE_KEY) ?? EMPTY_STORE),
        save: (s) => writeJSON('local', STORE_KEY, s),
      }),
  );
  useEffect(() => {
    void controller.init();
    if (import.meta.env.DEV) (window as unknown as { __movemindBluetooth?: BluetoothController }).__movemindBluetooth = controller;
    return () => controller.dispose();
  }, [controller]);
  return <BluetoothContext.Provider value={controller}>{children}</BluetoothContext.Provider>;
}

export function useBluetooth() {
  const ctx = useContext(BluetoothContext);
  if (!ctx) throw new Error('useBluetooth must be used inside BluetoothProvider');
  return ctx;
}

export function useBluetoothState<S>(selector: (s: BtSnapshot) => S): S {
  return useStoreSelector(useBluetooth().store, selector);
}

/** The active player (from a recognised Bluetooth device), or null. */
export function useActivePlayer() {
  return useBluetoothState((s) => s.player);
}
