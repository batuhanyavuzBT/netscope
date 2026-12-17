import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { scanLan } from '../services/lanScanner';
import { lookup } from '../services/lookup';
import { assessPorts, scanPorts } from '../services/portScanner';
import { getDefaultProbe } from '../services/probe';
import type { KnownDeviceMap } from '../services/knownDevices';
import { historyStore } from '../storage/history';
import { knownDeviceStore } from '../storage/knownDevices';
import type { Device, Finding, HistoryEntry, LookupResult, PortFinding, Progress, ScanStatus } from '../types';
import { compareIPv4, type Subnet } from '../utils/ip';

const IDLE_PROGRESS: Progress = { done: 0, total: 0 };

/** Çalışan işi iptal edebilen, bileşen kaldırılınca temizlenen AbortController. */
function useAbortable() {
  const controllerRef = useRef<AbortController | null>(null);
  const begin = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller;
  }, []);
  const abort = useCallback(() => controllerRef.current?.abort(), []);
  useEffect(() => abort, [abort]);
  return { begin, abort };
}

export function useProbe() {
  return useMemo(() => getDefaultProbe(), []);
}

export function useLanScan() {
  const probe = useProbe();
  const { begin, abort } = useAbortable();
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [progress, setProgress] = useState<Progress>(IDLE_PROGRESS);
  const [devices, setDevices] = useState<Device[]>([]);
  const [cidr, setCidr] = useState<string | null>(null);

  const start = useCallback(
    async (subnet: Subnet, selfIp?: string) => {
      const controller = begin();
      setStatus('running');
      setDevices([]);
      setCidr(subnet.cidr);
      try {
        const found = await scanLan({
          subnet,
          probe,
          selfIp,
          signal: controller.signal,
          onProgress: setProgress,
          onDevice: (device) =>
            setDevices((current) => [...current, device].sort((a, b) => compareIPv4(a.ip, b.ip))),
        });
        if (controller.signal.aborted) {
          setStatus('cancelled');
          return;
        }
        // Önceki taramalarla karşılaştırıp ilk kez görülen cihazları işaretle.
        const fresh = await knownDeviceStore.recordScan(
          subnet.cidr,
          found.map((device) => device.ip),
        );
        const marked = found.map((device) => ({ ...device, isNew: fresh.includes(device.ip) }));
        setDevices(marked);
        setStatus('done');
        await historyStore.add({
          type: 'lan',
          title: `Ağ keşfi · ${subnet.cidr}`,
          summary:
            fresh.length > 0
              ? `${marked.length} cihaz bulundu, ${fresh.length} tanesi yeni`
              : `${marked.length} cihaz bulundu`,
          cidr: subnet.cidr,
          devices: marked,
        });
      } catch {
        setStatus('error');
      }
    },
    [begin, probe],
  );

  return { status, progress, devices, cidr, start, cancel: abort, probeKind: probe.kind };
}

export function usePortScan() {
  const probe = useProbe();
  const { begin, abort } = useAbortable();
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [progress, setProgress] = useState<Progress>(IDLE_PROGRESS);
  const [ports, setPorts] = useState<PortFinding[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);

  const start = useCallback(
    async (host: string, portList: readonly number[]) => {
      const controller = begin();
      setStatus('running');
      setPorts([]);
      setFindings([]);
      try {
        const results = await scanPorts({
          host,
          ports: portList,
          probe,
          // HTTP yoklaması tam yanıt beklediğinden gömülü cihazların (modem,
          // yazıcı) yavaş web sunucuları için daha uzun süre ve az eşzamanlılık.
          timeoutMs: probe.kind === 'http' ? 6000 : 1500,
          concurrency: probe.kind === 'http' ? 6 : 16,
          signal: controller.signal,
          onProgress: setProgress,
          onResult: (finding) => setPorts((current) => [...current, finding].sort((a, b) => a.port - b.port)),
        });
        if (controller.signal.aborted) {
          setStatus('cancelled');
          return;
        }
        const assessed = assessPorts(results);
        const openCount = results.filter((result) => result.state === 'open').length;
        setPorts(results);
        setFindings(assessed);
        setStatus('done');
        await historyStore.add({
          type: 'ports',
          title: `Port taraması · ${host}`,
          summary: `${results.length} porttan ${openCount} tanesi açık`,
          host,
          ports: results,
          findings: assessed,
        });
      } catch {
        setStatus('error');
      }
    },
    [begin, probe],
  );

  return { status, progress, ports, findings, start, cancel: abort, probeKind: probe.kind };
}

export function useLookup() {
  const { begin } = useAbortable();
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(
    async (input: string) => {
      const controller = begin();
      setStatus('running');
      setError(null);
      try {
        const found = await lookup(input, controller.signal);
        if (controller.signal.aborted) return;
        setResult(found);
        setStatus('done');
        await historyStore.add({
          type: 'lookup',
          title: `Sorgu · ${found.query}`,
          summary: `${found.records.length} DNS kaydı, ${found.findings.length} bulgu`,
          result: found,
        });
      } catch (caught) {
        if (controller.signal.aborted) return;
        setResult(null);
        setError(caught instanceof Error ? caught.message : 'Sorgu başarısız oldu.');
        setStatus('error');
      }
    },
    [begin],
  );

  return { status, result, error, start };
}

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    historyStore.load().then((stored) => {
      if (!active) return;
      setEntries(stored);
      setLoaded(true);
    });
    const unsubscribe = historyStore.subscribe(setEntries);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return {
    entries,
    loaded,
    remove: (id: string) => historyStore.remove(id),
    clear: () => historyStore.clear(),
  };
}

export function useKnownDevices() {
  const [known, setKnown] = useState<KnownDeviceMap>({});

  useEffect(() => {
    let active = true;
    knownDeviceStore.load().then((stored) => {
      if (active) setKnown(stored);
    });
    const unsubscribe = knownDeviceStore.subscribe(setKnown);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return {
    known,
    update: (cidr: string, ip: string, changes: { name?: string; trusted?: boolean }) =>
      knownDeviceStore.update(cidr, ip, changes),
  };
}
