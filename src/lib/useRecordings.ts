"use client";
import { useCallback, useEffect, useState } from "react";
import { onUploaded, useOutbox } from "./outbox";
import { backend } from "./services";
import type { Recording } from "./types";
import { todayStr } from "./util";

/** My recordings: the ones on the server plus the ones still waiting on the phone. */
export function useRecordings() {
  const [server, setServer] = useState<Recording[]>([]);
  const outbox = useOutbox();
  const reload = useCallback(async () => setServer(await backend.listRecordings()), []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once, then on every finished upload
    void reload();
    return onUploaded(() => void reload());
  }, [reload]);

  const waiting = outbox.filter((o) => !server.some((s) => s.id === o.id));
  const all: Recording[] = [...server, ...waiting].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const today = todayStr();
  const todayCount = all.filter((r) => todayStr(new Date(r.createdAt)) === today).length;
  return { all, server, outbox, todayCount, reload };
}
