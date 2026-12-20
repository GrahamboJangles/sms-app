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
    <span className="avatar">
      {t.group ? (
        <>
          <img src={`/${t.id}.jpg`} alt="" />
          <img src={`/${t.id + 1}.jpg`} alt="" />
        </>
      ) : t.id < 12 ? (
        <img src={`/${t.id}.jpg`} alt="" />
      ) : (
        t.name[0]
      )}
    </span>
  );
}
function clock(d = new Date()) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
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
  const [threads, set] = useState(seed),
    [id, select] = useState(0),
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
    [remote, setRemote] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    server = useRef(false),
    queue = useRef(Promise.resolve());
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
        }
      } catch {
        // Unreadable local data — fall back to the seed conversations.
      }
    };
    fetch("/api/demo")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("offline"))))
      .then((data) => {
        if (saved(data)) {
          set(data);
          select(data.find((x) => !x.archive)?.id ?? data[0].id);
          server.current = true;
          setRemote(true);
        } else restore();
        load(true);
      })
      .catch(() => {
        restore();
        load(true);
      });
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
      clearInterval(timer);
      window.removeEventListener("keydown", esc);
      window.visualViewport?.removeEventListener("resize", size);
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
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
    open(true);
    update({ unread: 0 }, x.id);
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
  function create(value: string) {
    const name = value.trim();
    if (!name) return;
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
        {button("Profile", <img src="/11.jpg" alt="" />, undefined, "profile")}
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
                          <time>{last?.time}</time>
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
          {!listed.length && <p>No conversations found</p>}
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
                  {[t.group ? "Group conversation" : t.phone, ...(t.groups ?? [])].join(
                    " · ",
                  )}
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
                    {term ? "No matching messages" : "Send the first message"}
                  </p>
                )}
              </div>
            </div>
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
                {button("Attach photo", <Paperclip />, () =>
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
                    create(String(new FormData(e.currentTarget).get("to")));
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
                {threads
                  .filter((x) => !cg || x.groups?.includes(cg))
                  .map((x) => (
                    <button
                      className="action contact"
                      key={x.id}
                      onClick={() => create(x.name)}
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
              (draft.trim() || photo ? (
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
                <img width="48" src="/11.jpg" alt="" />
                Alex Morgan · Demo profile
              </div>
            )}
            {["Settings", "Profile"].includes(modal) && (
              <>
                <p>
                  BestSMS · Demo with fictional contacts. No real messages or
                  calls. Changes are saved{" "}
                  {remote
                    ? "for this browser on the server"
                    : "on this device"}
                  . Use sample photos only.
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
                  Reset demo
                </button>
              </>
            )}
            {modal === "Reset demo?" && (
              <button
                className="action"
                onClick={() => {
                  set(seed);
                  navigate("Messages");
                  select(0);
                }}
              >
                Discard changes and restore sample data
              </button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
