"use client";
import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  Clock3,
  Download,
  EllipsisVertical,
  MessageCircle,
  MessagesSquare,
  Paperclip,
  Phone,
  Pin,
  Plus,
  Search,
  Send,
  Settings,
  Smile,
  SquarePen,
  Tag,
  Users,
  X,
} from "lucide-react";
import { seed, Thread, Message } from "./data";
import {
  addSent,
  isNative,
  readMeta,
  readSent,
  RealSms,
  writeMeta,
  type MetaMap,
  type NativeContact,
  type NativeMessage,
  type NativeThread,
  type ThreadMeta,
} from "./native";

const emojis = [
  "❤️",
  "😂",
  "👍",
  "🔥",
  "😍",
  "😊",
  "🙌",
  "🎉",
  "😮",
  "🥹",
  "😎",
  "👋",
];
function rich(text: string) {
  return text
    .split(/(❤️|😂|👍|🔥|😍|😊|🙌|🎉|😮|🥹|😎|👋|🥾)/u)
    .map((part, i) =>
      i % 2 ? (
        <img
          className="emoji"
          key={i}
          src={`/emoji/${part.codePointAt(0)?.toString(16)}.svg`}
          alt={part}
        />
      ) : (
        part
      ),
    );
}
function Avatar({ t }: { t: Thread }) {
  return (
    <span className={"avatar" + (t.loading ? " loading" : "")}>
      {t.photo ? (
        <img src={t.photo} alt="" />
      ) : t.loading ? null : (
        (t.name[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}
function clock(d = new Date()) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
function dayDiff(ms: number) {
  return Math.round(
    (startOfDay(new Date()) - startOfDay(new Date(ms))) / 86400000,
  );
}
function listTime(ms: number) {
  const d = new Date(ms),
    diff = dayDiff(ms);
  if (diff <= 0) return clock(d);
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" as const }),
  });
}
function bubbleTime(ms: number) {
  const d = new Date(ms),
    diff = dayDiff(ms);
  if (diff <= 0) return clock(d);
  if (diff === 1) return "Yesterday " + clock(d);
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    ", " +
    clock(d)
  );
}
function dayLabel(ms: number) {
  const d = new Date(ms),
    diff = dayDiff(ms);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(d.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" as const }),
  });
}
function digits(value: string) {
  return value.replace(/\D/g, "");
}
function sameNumber(a: string, b: string) {
  const x = digits(a),
    y = digits(b);
  if (!x || !y) return a.trim().toLowerCase() === b.trim().toLowerCase();
  if (x === y) return true;
  return x.length >= 7 && y.length >= 7 && x.slice(-10) === y.slice(-10);
}
function phoneKey(phone: string) {
  let h = 0;
  for (const ch of phone) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return -(Math.abs(h) + 1);
}
function sentFor(address: string) {
  const all = readSent();
  if (all[address]) return all[address];
  const key = Object.keys(all).find((k) => sameNumber(k, address));
  return key ? all[key] : [];
}
function nativeToMessage(m: NativeMessage): Message {
  return {
    text: m.body || "",
    time: bubbleTime(m.time),
    at: m.time,
    mine: m.mine,
    image: m.image,
  };
}
function fromNative(n: NativeThread, meta: ThreadMeta | undefined): Thread {
  return {
    id: n.id,
    name: n.name || n.address,
    phone: n.address,
    photo: n.photo,
    remote: true,
    loaded: false,
    groups: meta?.groups,
    pin: meta?.pin,
    archive: meta?.archive,
    draft: meta?.draft,
    unread:
      n.unread && !(meta?.seen && meta.seen >= n.time)
        ? n.unread
        : undefined,
    messages: [
      {
        text: n.snippet || (n.hasImage ? "Photo" : "New conversation"),
        time: listTime(n.time),
        at: n.time,
        mine: n.mine,
      },
    ],
  };
}
function localThread(
  address: string,
  contact: NativeContact | undefined,
  meta: ThreadMeta | undefined,
): Thread {
  const items = sentFor(address);
  return {
    id: phoneKey(address),
    name: contact?.name || address,
    phone: address,
    photo: contact?.photo,
    remote: true,
    loaded: true,
    groups: meta?.groups,
    pin: meta?.pin,
    archive: meta?.archive,
    draft: meta?.draft,
    messages: items.map((s) => ({
      text: s.body,
      time: bubbleTime(s.at),
      at: s.at,
      mine: true,
    })),
  };
}
const loadingThread: Thread = {
  id: -1,
  name: "Loading…",
  phone: "",
  remote: true,
  loaded: true,
  placeholder: true,
  loading: true,
  messages: [],
};
const emptyThread: Thread = {
  id: -1,
  name: "No conversations",
  phone: "",
  remote: true,
  loaded: true,
  placeholder: true,
  messages: [],
};
const seeded = () => seed.find((x) => !x.archive)?.id ?? seed[0].id;
function saved(data: unknown): data is Thread[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (x) => typeof x?.name === "string" && Array.isArray(x.messages),
    )
  );
}
const localKey = "bestsms-demo";
export default function Home() {
  const [threads, set] = useState<Thread[]>([loadingThread]),
    [id, select] = useState(-1),
    [mobile, open] = useState(false),
    [folder, go] = useState("Messages"),
    [filter, focus] = useState("All"),
    [q, query] = useState(""),
    [modal, show] = useState(""),
    [term, search] = useState(""),
    [inside, find] = useState(false),
    [photo, attach] = useState(""),
    [view, zoom] = useState(""),
    [index, pick] = useState(0),
    [ready, load] = useState(false),
    [error, warn] = useState(""),
    [group, groupBy] = useState(""),
    [cg, setCg] = useState(""),
    [remote, setRemote] = useState(false),
    [contacts, setContacts] = useState<NativeContact[]>([]),
    [contactsStatus, setContactsStatus] = useState<
      "loading" | "ready" | "denied"
    >("loading");
  const log = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    server = useRef(false),
    queue = useRef(Promise.resolve()),
    native = useRef(false),
    metaRef = useRef<MetaMap>({}),
    contactsRef = useRef<NativeContact[]>([]),
    idRef = useRef(-1),
    threadsRef = useRef<Thread[]>(threads),
    refreshRef = useRef<() => void>(() => {}),
    loadRef = useRef<(x: Thread) => void>(() => {});
  useEffect(() => {
    idRef.current = id;
    threadsRef.current = threads;
  }, [id, threads]);
  const t = threads.find((x) => x.id === id) || threads[0],
    draft = t.draft || "",
    arch = folder === "Archived",
    total = threads.filter((x) => x.unread && !x.archive).length,
    groups = [...new Set(threads.flatMap((x) => x.groups ?? []))].sort();
  const countIn = (g: string) =>
    threads.filter((x) => !!x.archive === arch && (!g || x.groups?.includes(g)))
      .length;
  const listed = threads.filter(
    (x) =>
      !x.placeholder &&
      !!x.archive === arch &&
      (filter === "All" || (filter === "Group chats" ? x.group : x.unread)) &&
      (!group || !!x.groups?.includes(group)) &&
      [x.name, x.phone, ...(x.groups ?? []), ...x.messages.map((m) => m.text)]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const scheduled = threads.flatMap((x) =>
    x.messages.filter((m) => m.due).map((m) => ({ m, x })),
  );
  useEffect(() => {
    const restore = () => {
      try {
        const data = JSON.parse(localStorage.getItem(localKey) || "null");
        if (saved(data)) {
          set(data);
          select(data.find((x) => !x.archive)?.id ?? data[0].id);
          return true;
        }
      } catch {
        // Unreadable local data — fall back to the seed conversations.
      }
      return false;
    };
    const loadSeed = () => {
      set(seed);
      select(seeded());
    };
    let stopNative: (() => void) | undefined;
    if (isNative()) {
      // Real device mode: read SMS/MMS threads and contacts through the
      // native bridge instead of the demo API/seed data.
      native.current = true;
      metaRef.current = readMeta();
      const mergeLocal = (phone: string, rows: Message[]) => {
        const merged = new Map<number, Message>();
        for (const m of rows) if (m.at) merged.set(m.at, m);
        for (const s of sentFor(phone)) {
          // Some Android versions store sent SMS in the system provider too;
          // skip our local copy when the provider already has the message.
          const duplicate = rows.some(
            (r) =>
              r.mine &&
              r.text === s.body &&
              Math.abs((r.at ?? 0) - s.at) < 30000,
          );
          if (duplicate) continue;
          merged.set(s.at, {
            text: s.body,
            time: bubbleTime(s.at),
            at: s.at,
            mine: true,
          });
        }
        return [...merged.values()].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
      };
      const loadNativeMessages = async (x: Thread) => {
        try {
          const { messages } = await RealSms.getMessages({ threadId: x.id });
          const rows = mergeLocal(x.phone, messages.map(nativeToMessage));
          set((prev) =>
            prev.map((v) => {
              if (v.id !== x.id) return v;
              const merged = new Map<number, Message>();
              const lastRow = rows.at(-1)?.at ?? 0;
              for (const m of rows) if (m.at) merged.set(m.at, m);
              // Keep messages sent from this app while the history loaded.
              for (const m of v.messages)
                if (m.at && m.at > lastRow) merged.set(m.at, m);
              const list = [...merged.values()].sort(
                (a, b) => (a.at ?? 0) - (b.at ?? 0),
              );
              return {
                ...v,
                loaded: true,
                messages: list.length ? list : v.messages,
              };
            }),
          );
        } catch {
          // Keep the preview message if the history cannot be read.
        }
      };
      loadRef.current = (x) => {
        void loadNativeMessages(x);
      };
      const loadContacts = async (
        force: boolean,
        contactsPerm: string | undefined,
      ) => {
        if (contactsPerm !== "granted") {
          contactsRef.current = [];
          setContacts([]);
          setContactsStatus("denied");
          return;
        }
        if (!force && contactsRef.current.length) return;
        try {
          const { contacts: list } = await RealSms.getContacts();
          contactsRef.current = list;
          setContacts(list);
          setContactsStatus("ready");
          set((prev) =>
            prev.map((x) => {
              if (!x.remote || x.id >= 0 || x.placeholder) return x;
              const c = list.find((v) => sameNumber(v.phone, x.phone));
              return c && (c.name !== x.name || c.photo !== x.photo)
                ? { ...x, name: c.name, photo: c.photo }
                : x;
            }),
          );
        } catch {
          setContactsStatus("ready");
        }
      };
      const refresh = async (initial: boolean) => {
        try {
          let perm = await RealSms.checkPermissions();
          if (
            initial &&
            (perm.sms !== "granted" || perm.contacts !== "granted")
          ) {
            perm = await RealSms.requestPermissions();
          }
          // Contacts load in the background so a large address book never
          // delays showing the SMS threads.
          void loadContacts(initial, perm.contacts);
          if (perm.sms !== "granted") {
            if (initial) {
              set([emptyThread]);
              select(-1);
              warn("Allow SMS access to see your real messages.");
              load(true);
            }
            return;
          }
          const res = await RealSms.getThreads();
          const meta = readMeta();
          metaRef.current = meta;
          const prevOpen = threadsRef.current.find(
            (x) => x.id === idRef.current,
          );
          const mapped = res.threads.map((n) => fromNative(n, meta[n.address]));
          // Overlay messages sent from this app (they are not written to the
          // system SMS database unless we are the default SMS app).
          for (const [address, items] of Object.entries(readSent())) {
            if (!items.length) continue;
            const last = items[items.length - 1];
            let target = mapped.find((v) => sameNumber(v.phone, address));
            if (!target) {
              target = localThread(
                address,
                contactsRef.current.find((c) => sameNumber(c.phone, address)),
                meta[address],
              );
              mapped.push(target);
            } else if (last.at >= (target.messages[0]?.at ?? 0)) {
              target.messages = [
                {
                  text: last.body,
                  time: listTime(last.at),
                  at: last.at,
                  mine: true,
                },
              ];
            }
          }
          // Keep the currently open conversation fresh (new incoming SMS).
          const same = prevOpen
            ? mapped.find((x) => sameNumber(x.phone, prevOpen.phone))
            : undefined;
          if (!initial && same && prevOpen?.loaded && same.id > 0) {
            try {
              const { messages } = await RealSms.getMessages({
                threadId: same.id,
              });
              same.messages = mergeLocal(
                same.phone,
                messages.map(nativeToMessage),
              );
              same.loaded = true;
              same.unread = undefined;
              meta[same.phone] = {
                ...(meta[same.phone] ?? {}),
                seen: Date.now(),
              };
              writeMeta(meta);
            } catch {
              // Keep preview data.
            }
          }
          if (!mapped.length) mapped.push(emptyThread);
          const lastAt = (x: Thread) => x.messages.at(-1)?.at ?? 0;
          mapped.sort((a, b) => lastAt(b) - lastAt(a));
          set(mapped);
          if (initial) {
            const openThread = mapped.find((x) => !x.archive) ?? mapped[0];
            if (openThread) {
              idRef.current = openThread.id;
              select(openThread.id);
              if (!openThread.loaded) void loadNativeMessages(openThread);
            }
            load(true);
          } else if (same) {
            idRef.current = same.id;
            select(same.id);
            if (prevOpen?.loaded && same.id > 0 && !same.loaded) {
              void loadNativeMessages(same);
            }
          } else if (!prevOpen || prevOpen.placeholder) {
            const openThread = mapped.find((x) => !x.archive) ?? mapped[0];
            if (openThread) {
              idRef.current = openThread.id;
              select(openThread.id);
              if (!openThread.loaded) void loadNativeMessages(openThread);
            }
          }
        } catch {
          if (initial) {
            set([emptyThread]);
            select(-1);
            warn("Could not read SMS on this device.");
            load(true);
          }
        }
      };
      refreshRef.current = () => {
        void refresh(false);
      };
      void refresh(true);
      const onVisible = () => {
        if (document.visibilityState === "visible") void refresh(false);
      };
      document.addEventListener("visibilitychange", onVisible);
      const poll = setInterval(() => {
        if (document.visibilityState === "visible") void refresh(false);
      }, 20000);
      stopNative = () => {
        document.removeEventListener("visibilitychange", onVisible);
        clearInterval(poll);
      };
    } else {
      fetch("/api/demo")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("offline"))))
        .then((data) => {
          if (saved(data)) {
            set(data);
            select(data.find((x) => !x.archive)?.id ?? data[0].id);
            server.current = true;
            setRemote(true);
          } else if (!restore()) loadSeed();
          load(true);
        })
        .catch(() => {
          if (!restore()) loadSeed();
          load(true);
        });
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show("");
        find(false);
        search("");
      }
    };
    window.addEventListener("keydown", esc);
    const size = () => {
      const el = log.current;
      const pinned =
        el && el.scrollHeight - el.scrollTop - el.clientHeight < 35;
      document.documentElement.style.setProperty(
        "--height",
        `${window.visualViewport?.height ?? window.innerHeight}px`,
      );
      if (pinned) requestAnimationFrame(() => (el.scrollTop = el.scrollHeight));
    };
    size();
    window.visualViewport?.addEventListener("resize", size);
    const timer = setInterval(
      () =>
        set((prev) =>
          prev.some((x) => x.messages.some((m) => m.due && m.due <= Date.now()))
            ? prev.map((x) => ({
                ...x,
                messages: x.messages.map((m) =>
                  m.due && m.due <= Date.now()
                    ? { ...m, due: undefined, time: clock(new Date(m.due)) }
                    : m,
                ),
              }))
            : prev,
        ),
      1000,
    );
    return () => {
      stopNative?.();
      clearInterval(timer);
      window.removeEventListener("keydown", esc);
      window.visualViewport?.removeEventListener("resize", size);
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      if (native.current) {
        const meta = metaRef.current;
        for (const x of threads) {
          if (!x.remote) continue;
          meta[x.phone] = {
            ...(meta[x.phone] ?? {}),
            groups: x.groups?.length ? x.groups : undefined,
            pin: x.pin || undefined,
            archive: x.archive || undefined,
            draft: x.draft || undefined,
          };
        }
        writeMeta(meta);
        return;
      }
      try {
        localStorage.setItem(localKey, JSON.stringify(threads));
      } catch {
        if (!server.current)
          warn("Could not save. Try smaller photos or reset in Settings.");
      }
      if (!server.current) return;
      queue.current = queue.current
        .then(async () => {
          const r = await fetch("/api/demo", {
            method: "POST",
            body: JSON.stringify(threads),
          });
          warn(
            r.ok
              ? ""
              : "Could not save. Try smaller photos or reset in Settings.",
          );
        })
        .catch(() => warn("Could not save demo changes."));
    }, 120);
    return () => clearTimeout(timer);
  }, [threads, ready]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [id, t.messages.length, mobile, inside, photo]);
  function update(change: Partial<Thread>, key = t.id) {
    set((prev) => prev.map((x) => (x.id === key ? { ...x, ...change } : x)));
  }
  function toggleGroup(name: string) {
    const current = t.groups ?? [];
    update({
      groups: current.includes(name)
        ? current.filter((g) => g !== name)
        : [...current, name],
    });
  }
  function addGroup(value: string) {
    const name = value.trim();
    if (!name) return;
    const existing =
      groups.find((g) => g.toLowerCase() === name.toLowerCase()) ?? name;
    const current = t.groups ?? [];
    if (!current.includes(existing)) update({ groups: [...current, existing] });
  }
  function choose(x: Thread) {
    select(x.id);
    idRef.current = x.id;
    open(true);
    update({ unread: 0 }, x.id);
    if (x.remote && !x.placeholder) {
      const meta = metaRef.current;
      meta[x.phone] = { ...(meta[x.phone] ?? {}), seen: Date.now() };
      writeMeta(meta);
      if (!x.loaded) loadRef.current(x);
    }
    attach("");
    find(false);
    search("");
    show("");
  }
  function navigate(name: string) {
    go(name);
    focus("All");
    groupBy("");
    query("");
    open(false);
    show("");
    const first = threads.find((x) => !!x.archive === (name === "Archived"));
    if (first) select(first.id);
    attach("");
    search("");
    find(false);
  }
  function send(due?: number) {
    if (!draft.trim() && !photo) return;
    if (t.remote) {
      if (!draft.trim()) {
        warn("Photo messages aren't supported for real SMS yet.");
        return;
      }
      if (due) {
        warn("Scheduled sending isn't available for real SMS yet.");
        return;
      }
      const body = draft.trim();
      const at = Date.now();
      const target = t;
      const message: Message = {
        text: body,
        time: clock(new Date(at)),
        at,
        mine: true,
      };
      const resetUi = () => {
        go("Messages");
        focus("All");
        groupBy("");
        query("");
        attach("");
        show("");
        find(false);
        search("");
      };
      RealSms.sendSms({ address: target.phone, body })
        .then(() => {
          addSent(target.phone, { id: String(at), body, at });
          const meta = metaRef.current;
          meta[target.phone] = {
            ...(meta[target.phone] ?? {}),
            seen: Date.now(),
          };
          writeMeta(meta);
          set((prev) => {
            const cur = prev.find((x) => x.id === target.id) ?? target;
            return [
              {
                ...cur,
                draft: "",
                archive: false,
                unread: 0,
                messages: [...cur.messages, message],
              },
              ...prev.filter((x) => x.id !== target.id),
            ];
          });
          resetUi();
          input.current?.focus();
        })
        .catch(() =>
          warn("Could not send SMS. Check the SMS permission and signal."),
        );
      resetUi();
      return;
    }
    const message: Message = {
      text: draft.trim(),
      time: clock(),
      mine: true,
      image: photo,
      due,
    };
    set([
      {
        ...t,
        draft: "",
        archive: false,
        unread: 0,
        messages: [...t.messages, message],
      },
      ...threads.filter((x) => x.id !== t.id),
    ]);
    go("Messages");
    focus("All");
    groupBy("");
    query("");
    attach("");
    show("");
    find(false);
    search("");
    input.current?.focus();
  }
  function startChat(name: string, phone: string, photo?: string) {
    const existing = threads.find((x) => sameNumber(x.phone, phone));
    const x: Thread = existing ?? {
      id: phoneKey(phone),
      name,
      phone,
      photo,
      remote: true,
      loaded: true,
      messages: [],
    };
    if (!existing) set((prev) => [x, ...prev]);
    go(existing?.archive ? "Archived" : "Messages");
    focus("All");
    groupBy("");
    query("");
    choose(x);
  }
  async function create(value: string) {
    const name = value.trim();
    if (!name) return;
    if (native.current) {
      let list = contacts;
      if (!list.length) {
        try {
          const res = await RealSms.getContacts();
          list = res.contacts;
          contactsRef.current = list;
          setContacts(list);
          setContactsStatus("ready");
        } catch {
          // Search only the typed value.
        }
      }
      const contact = list.find(
        (c) =>
          c.name.toLowerCase() === name.toLowerCase() ||
          sameNumber(c.phone, name),
      );
      const phone =
        contact?.phone ?? (/^[+\d ()-]{3,}$/.test(name) ? name : "");
      if (!phone) {
        warn("Pick a contact or enter a phone number.");
        return;
      }
      startChat(contact?.name ?? phone, phone, contact?.photo);
      return;
    }
    const existing = threads.find(
      (x) => x.name.toLowerCase() === name.toLowerCase() || x.phone === name,
    );
    const x = existing || {
      name,
      id: Date.now(),
      phone: /^[+\d ()-]+$/.test(name) ? name : "Demo contact",
      messages: [],
    };
    if (!existing) set([x, ...threads]);
    go(x.archive ? "Archived" : "Messages");
    focus("All");
    groupBy("");
    query("");
    choose(x);
  }
  function emoji(e: string) {
    if (modal === "React") {
      update({
        messages: t.messages.map((m, i) =>
          i === index ? { ...m, reaction: e === m.reaction ? "" : e } : m,
        ),
      });
    } else {
      update({ draft: draft + e });
      input.current?.focus();
    }
    show("");
  }
  const button = (
    name: string,
    icon: React.ReactNode,
    action = () => show(name),
    cls = "",
  ) => (
    <button
      className={"icon " + cls}
      aria-label={name}
      title={name}
      onClick={action}
    >
      {icon}
    </button>
  );
  return (
    <main className={mobile ? "opened" : ""}>
      <nav>
        <div className="logo" aria-label="BestSMS" title="BestSMS">
          <MessageCircle size={39} fill="currentColor" />
          <i />
        </div>
        {button(
          "Messages",
          <MessagesSquare />,
          () => navigate("Messages"),
          !arch ? "active" : "",
        )}
        {button("Contacts", <Users />, () => {
          setCg("");
          show("Contacts");
        })}
        {button("Scheduled", <Clock3 />)}
        {button(
          "Archived",
          <Archive />,
          () => navigate("Archived"),
          arch ? "active" : "",
        )}
        <div className="grow" />
        {button("Settings", <Settings />)}
        {button(
          "Profile",
          <span className="me">A</span>,
          undefined,
          "profile",
        )}
      </nav>
      <aside>
        <div className="listHead">
          <div className="row">
            <h1>{folder}</h1>
            {button(
              "New message",
              <SquarePen />,
              () => {
                setCg("");
                show("New message");
              },
              "primary",
            )}
          </div>
          <label className="search">
            <Search />
            <input
              aria-label="Search messages"
              placeholder="Search messages"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            {q && button("Clear", <X />, () => query(""))}
          </label>
          <div className="filters">
            {["All", "Unread", "Group chats"].map((f) => (
              <button
                key={f}
                onClick={() => focus(f)}
                className={filter === f ? "chosen" : ""}
              >
                {f}
                {f === "Unread" && !!total && !arch && <b>{total}</b>}
              </button>
            ))}
          </div>
          <div className="filters tags" aria-label="Filter by contact group">
            {["", ...groups].map((g) => (
              <button
                key={g || "everyone"}
                onClick={() => groupBy(g)}
                className={group === g ? "chosen" : ""}
                aria-pressed={group === g}
                title={g ? `Show ${g} only` : "Show everyone"}
              >
                {g || "Everyone"}
                {!!g && <b>{countIn(g)}</b>}
              </button>
            ))}
            <button
              onClick={() => show("Details")}
              aria-label="Edit groups"
              title="Edit groups"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
        <div className="list">
          {[true, false].map((p) => {
            const rows = listed.filter((x) => !!x.pin === p);
            return rows.length ? (
              <section key={String(p)}>
                <h3>
                  {p ? (
                    <>
                      <Pin size={14} /> Pinned
                    </>
                  ) : (
                    "Recent"
                  )}
                </h3>
                {rows.map((x) => {
                  const last = x.messages.at(-1);
                  return (
                    <button
                      key={x.id}
                      className={
                        "thread " +
                        (id === x.id ? "selected " : "") +
                        (x.unread ? "unread" : "")
                      }
                      onClick={() => choose(x)}
                    >
                      <Avatar t={x} />
                      <span className="grow">
                        <span className="row">
                          <strong>{x.name}</strong>
                          <time>{last?.at ? listTime(last.at) : last?.time}</time>
                        </span>
                        <span className="row preview">
                          <span>
                            {x.draft ? (
                              "Draft: " + x.draft
                            ) : (
                              <>
                                {last?.due ? (
                                  "Scheduled: "
                                ) : last?.mine ? (
                                  <CheckCheck size={16} />
                                ) : null}
                                {rich(
                                  last?.text ||
                                    (last?.image
                                      ? "Photo"
                                      : "New conversation"),
                                )}
                              </>
                            )}
                          </span>
                          {!!x.unread && <b>{x.unread}</b>}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </section>
            ) : null;
          })}
          {!listed.length && (
            <p>
              {threads.some((x) => x.loading)
                ? "Loading conversations…"
                : "No conversations found"}
            </p>
          )}
        </div>
      </aside>
      <article>
        {!!t.archive !== arch ? (
          <div className="empty">No conversations here</div>
        ) : (
          <>
            <header>
              {button("Back", <ArrowLeft />, () => open(false), "back")}
              <Avatar t={t} />
              <button className="identity grow" onClick={() => show("Details")}>
                <strong>{t.name}</strong>
                <small>
                  {t.placeholder
                    ? "SMS & contacts"
                    : [
                        t.group ? "Group conversation" : t.phone,
                        ...(t.groups ?? []),
                      ].join(" · ")}
                </small>
              </button>
              {button("Search conversation", <Search />, () => {
                find(!inside);
                search("");
              })}
              {!t.group && button("Call", <Phone />)}
              {button("More options", <EllipsisVertical />, () =>
                show("Details"),
              )}
            </header>
            {inside && (
              <label className="search inner">
                <Search />
                <input
                  autoFocus
                  placeholder="Search this conversation"
                  value={term}
                  onChange={(e) => search(e.target.value)}
                />
                {button("Close search", <X />, () => {
                  search("");
                  find(false);
                })}
              </label>
            )}
            <div className="log" ref={log}>
              <div className="history">
                <div className="date">
                  {inside
                    ? "Search results"
                    : t.messages[0]?.at
                      ? dayLabel(t.messages[0].at)
                      : t.messages[0]?.time.includes(":")
                        ? "Today"
                        : t.messages[0]?.time || "Today"}
                </div>
                {t.messages.map((m, i) => {
                  if (!m.text.toLowerCase().includes(term.toLowerCase()))
                    return null;
                  const grouped = m.mine && t.messages[i + 1]?.mine && !inside;
                  return (
                    <div
                      key={i}
                      className={
                        "msg " +
                        (m.mine ? "mine " : "") +
                        (grouped ? "grouped" : "")
                      }
                    >
                      {!m.mine && <Avatar t={t} />}
                      <div className="stack">
                        <div className="bubble">
                          {m.image && (
                            <button
                              className="picture"
                              aria-label="View image"
                              onClick={() => {
                                zoom(m.image!);
                                show("Image");
                              }}
                            >
                              <img src={m.image} alt="Shared photo" />
                            </button>
                          )}
                          {m.text && (
                            <button
                              className="text"
                              onClick={() => {
                                pick(i);
                                show("React");
                              }}
                            >
                              {rich(m.text)}
                            </button>
                          )}
                          {button(
                            "React",
                            <Smile />,
                            () => {
                              pick(i);
                              show("React");
                            },
                            "react",
                          )}
                          {m.reaction && (
                            <button
                              className="reaction"
                              onClick={() => {
                                pick(i);
                                show("React");
                              }}
                            >
                              {rich(m.reaction)}
                            </button>
                          )}
                        </div>
                        {(!grouped || m.due) && (
                          <time>
                            {m.due ? (
                              <>
                                <Clock3 size={13} />{" "}
                                {new Date(m.due).toLocaleString()}
                              </>
                            ) : (
                              m.time
                            )}
                            {m.mine && !m.due && <CheckCheck size={17} />}
                          </time>
                        )}
                      </div>
                    </div>
                  );
                })}
                {!t.messages.some((m) =>
                  m.text.toLowerCase().includes(term.toLowerCase()),
                ) && (
                  <p>
                    {term
                      ? "No matching messages"
                      : t.loading
                        ? "Loading your messages…"
                        : t.placeholder
                          ? "No messages yet"
                          : "Send the first message"}
                  </p>
                )}
              </div>
            </div>
            {!t.placeholder && (
            <footer>
              {photo && (
                <div className="attachment">
                  <img src={photo} alt="Preview" />
                  {button("Remove attachment", <X />, () => attach(""))}
                </div>
              )}
              <div className="composer">
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    e.target.value = "";
                    if (
                      f.size > 1200000 ||
                      !/^image\/(png|webp|jpeg)$/.test(f.type)
                    )
                      return warn("Choose a JPG, PNG or WebP under 1.2 MB.");
                    const r = new FileReader();
                    r.onload = () => attach(String(r.result));
                    r.readAsDataURL(f);
                  }}
                />
                {!t.remote &&
                  button("Attach photo", <Paperclip />, () =>
                    file.current?.click(),
                  )}
                <textarea
                  ref={input}
                  rows={1}
                  aria-label="Message"
                  placeholder="Type a message..."
                  value={draft}
                  onChange={(e) => update({ draft: e.target.value })}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                {button("Emoji", <Smile />)}
                {button("Schedule message", <CalendarClock />)}
                {button("Send message", <Send />, () => send(), "primary")}
              </div>
            </footer>
            )}
          </>
        )}
      </article>
      {error && (
        <button className="notice" onClick={() => warn("")}>
          {error} ×
        </button>
      )}
      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={modal}
          >
            <div className="row">
              <h2>{modal === "Details" ? t.name : modal}</h2>
              {button("Close", <X />, () => show(""))}
            </div>
            {["Contacts", "New message"].includes(modal) && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void create(String(new FormData(e.currentTarget).get("to")));
                  }}
                >
                  <input
                    name="to"
                    autoFocus
                    placeholder="Name or phone number"
                    required
                    maxLength={64}
                  />
                  <button className="primary icon" title="Start chat">
                    <Plus />
                  </button>
                </form>
                <div className="filters tags" aria-label="Filter contacts by group">
                  {["", ...groups].map((g) => (
                    <button
                      type="button"
                      key={g || "everyone"}
                      onClick={() => setCg(g)}
                      className={cg === g ? "chosen" : ""}
                      aria-pressed={cg === g}
                    >
                      {g || "Everyone"}
                    </button>
                  ))}
                </div>
                {native.current ? (
                  <>
                    {contacts
                      .filter((c) => {
                        if (!cg) return true;
                        const th = threads.find((x) =>
                          sameNumber(x.phone, c.phone),
                        );
                        return !!th?.groups?.includes(cg);
                      })
                      .map((c) => {
                        const th = threads.find((x) =>
                          sameNumber(x.phone, c.phone),
                        );
                        return (
                          <button
                            className="action contact"
                            key={c.id}
                            onClick={() => startChat(c.name, c.phone, c.photo)}
                          >
                            <span className="avatar">
                              {c.photo ? (
                                <img src={c.photo} alt="" />
                              ) : (
                                (c.name[0] ?? "?").toUpperCase()
                              )}
                            </span>
                            <span className="grow">
                              <strong>{c.name}</strong>
                              <small>
                                {c.phone}
                                {th?.groups?.length
                                  ? " · " + th.groups.join(" · ")
                                  : ""}
                              </small>
                            </span>
                          </button>
                        );
                      })}
                    {!contacts.some((c) => {
                      if (!cg) return true;
                      const th = threads.find((x) =>
                        sameNumber(x.phone, c.phone),
                      );
                      return !!th?.groups?.includes(cg);
                    }) && (
                      <p>
                        {contacts.length
                          ? "No contacts in this group"
                          : contactsStatus === "loading"
                            ? "Loading contacts…"
                            : contactsStatus === "denied"
                              ? "No contacts to show. Allow contacts access to see your address book."
                              : "No contacts found on this device."}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {threads
                      .filter((x) => !cg || x.groups?.includes(cg))
                      .map((x) => (
                        <button
                          className="action contact"
                          key={x.id}
                          onClick={() => void create(x.name)}
                        >
                          <Avatar t={x} />
                          <span className="grow">
                            <strong>{x.name}</strong>
                            <small>
                              {x.groups?.length
                                ? x.groups.join(" · ")
                                : "No groups"}
                            </small>
                          </span>
                        </button>
                      ))}
                    {!threads.some((x) => !cg || x.groups?.includes(cg)) && (
                      <p>No contacts in this group</p>
                    )}
                  </>
                )}
              </>
            )}
            {modal === "Details" && (
              <>
                <p>
                  {[t.group ? "Group conversation" : t.phone, ...(t.groups ?? [])].join(
                    " · ",
                  )}
                </p>
                <div className="groupPicker">
                  <h3>
                    <Tag size={14} /> Contact groups
                  </h3>
                  <div className="chips">
                    {groups.map((g) => (
                      <button
                        type="button"
                        key={g}
                        className={t.groups?.includes(g) ? "chosen" : ""}
                        aria-pressed={!!t.groups?.includes(g)}
                        onClick={() => toggleGroup(g)}
                      >
                        {g}
                      </button>
                    ))}
                    {!groups.length && <small>No groups yet.</small>}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addGroup(
                        String(new FormData(e.currentTarget).get("group") ?? ""),
                      );
                      e.currentTarget.reset();
                    }}
                  >
                    <input
                      name="group"
                      placeholder="New group name"
                      required
                      maxLength={24}
                    />
                    <button className="primary icon" title="Create group">
                      <Plus />
                    </button>
                  </form>
                </div>
                <button
                  className="action"
                  onClick={() => {
                    update({ pin: !t.pin });
                    show("");
                  }}
                >
                  <Pin />
                  {t.pin ? "Unpin" : "Pin"} conversation
                </button>
                <button
                  className="action"
                  onClick={() => {
                    update({ archive: !t.archive });
                    navigate(folder);
                    const next = threads.find(
                      (x) => x.id !== id && !!x.archive === arch,
                    );
                    if (next) select(next.id);
                  }}
                >
                  <Archive />
                  {arch ? "Restore" : "Archive"} conversation
                </button>
                <button
                  className="action"
                  onClick={() => {
                    update({ unread: 1 });
                    open(false);
                    show("");
                  }}
                >
                  <MessageCircle />
                  Mark unread
                </button>
              </>
            )}
            {modal === "Call" && (
              <p>
                Demo only — no call placed to {t.name} ({t.phone}).
              </p>
            )}
            {modal === "Image" && (
              <img className="large" src={view} alt="Shared photo" />
            )}
            {["React", "Emoji"].includes(modal) && (
              <div className="emojis">
                {emojis.map((e) => (
                  <button key={e} onClick={() => emoji(e)}>
                    {rich(e)}
                  </button>
                ))}
              </div>
            )}
            {modal === "Schedule message" &&
              (t.remote ? (
                <p>Scheduled sending isn&apos;t available for real SMS yet.</p>
              ) : draft.trim() || photo ? (
                <>
                  <p>
                    Schedule a demo message to {t.name}. It will be marked sent
                    when the demo is open.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const date = new Date(
                        String(new FormData(e.currentTarget).get("date")),
                      ).getTime();
                      if (date > Date.now()) send(date);
                      else warn("Choose a future time.");
                    }}
                  >
                    <input type="datetime-local" name="date" required />
                    <button className="primary icon" aria-label="Schedule">
                      <Send />
                    </button>
                  </form>
                </>
              ) : (
                <p>Write a message or attach a photo first.</p>
              ))}
            {modal === "Scheduled" &&
              (scheduled.length ? (
                scheduled.map(({ x, m }, i) => (
                  <div className="row" key={i}>
                    <div className="grow">
                      {x.name} · {new Date(m.due!).toLocaleString()}
                      <p>{m.text || "Photo"}</p>
                    </div>
                    {button("Cancel scheduled message", <X />, () =>
                      update(
                        { messages: x.messages.filter((v) => v !== m) },
                        x.id,
                      ),
                    )}
                  </div>
                ))
              ) : (
                <p>No scheduled messages</p>
              ))}
            {modal === "Profile" && (
              <div className="action">
                <span className="me">A</span>
                {native.current ? "You" : "Alex Morgan · Demo profile"}
              </div>
            )}
            {["Settings", "Profile"].includes(modal) && (
              <>
                <p>
                  {native.current
                    ? "BestSMS · Shows the real SMS and contacts on this device. Groups, pins, archived chats and drafts are saved on this device. Photo messages and scheduled sending aren't available yet for real SMS."
                    : `BestSMS · Demo with fictional contacts. No real messages or calls. Changes are saved ${
                        remote ? "for this browser on the server" : "on this device"
                      }. Use sample photos only.`}
                </p>
                <a className="action" download href="/bestsms.patch">
                  <Download />
                  Android layout patch
                </a>
                <a
                  className="action"
                  download="messages.json"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(threads))
                  }
                >
                  <Download />
                  Export conversations
                </a>
                <button className="action" onClick={() => show("Reset demo?")}>
                  {native.current ? "Reset local data" : "Reset demo"}
                </button>
              </>
            )}
            {modal === "Reset demo?" && (
              <button
                className="action"
                onClick={() => {
                  if (native.current) {
                    try {
                      localStorage.removeItem("bestsms-native-meta");
                      localStorage.removeItem("bestsms-native-sent");
                    } catch {
                      // Ignore storage errors.
                    }
                    metaRef.current = {};
                    show("");
                    refreshRef.current();
                    return;
                  }
                  set(seed);
                  navigate("Messages");
                  select(0);
                }}
              >
                {native.current
                  ? "Clear local groups, pins, drafts and sent history"
                  : "Discard changes and restore sample data"}
              </button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
