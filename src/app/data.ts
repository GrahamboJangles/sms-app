export type Message = {
  text: string;
  time: string;
  at?: number;
  mine?: boolean;
  image?: string;
  reaction?: string;
  due?: number;
};
export type Thread = {
  id: number;
  name: string;
  phone: string;
  photo?: string;
  group?: boolean;
  groups?: string[];
  pin?: boolean;
  archive?: boolean;
  unread?: number;
  draft?: string;
  remote?: boolean;
  loaded?: boolean;
  placeholder?: boolean;
  loading?: boolean;
  messages: Message[];
};
const seedGroups: Record<number, string[]> = {
  0: ["Friends"],
  1: ["Coworkers"],
  2: ["Friends"],
  3: ["Coworkers"],
  4: ["Family"],
  5: ["Friends"],
  6: ["Friends"],
  7: ["Coworkers"],
  8: ["Coworkers", "Friends"],
  9: ["Neighbors"],
  10: ["Family"],
};
export const seed: Thread[] = [
  ["Maya Chen", "Perfect! See you then 😊", "10:42 AM"],
  ["James Wilson", "Did you see the game last night?", "9:58 AM", 2],
  ["Weekend Crew", "Sophie: I’m bringing snacks!", "9:45 AM", 4],
  ["Noah Brooks", "Thanks for sending that over", "9:12 AM"],
  ["Mom", "Call me when you get a chance ❤️", "8:36 AM", 1],
  ["Lucas Miller", "I’ll be there in 10", "Yesterday"],
  ["Sophie Davis", "That sounds great!", "Yesterday"],
  ["Design Team", "Alex: Updated the mockups", "Yesterday"],
  ["Olivia Taylor", "Coffee this week?", "Monday"],
  ["Ethan Parker", "Just got home", "Monday"],
  ["Chloe Lewis", "Happy birthday! 🎉", "Sunday"],
].map(([name, text, time, n], id) => ({
  name: String(name),
  id,
  phone: `(415) 555-01${String(id + 10)}`,
  group: id === 2 || id === 7,
  groups: seedGroups[id],
  pin: id < 2,
  unread: Number(n) || 0,
  archive: id === 10,
  messages:
    id === 0
      ? [
          {
            text: "Hey! Still up for a hike this weekend? 🥾",
            time: "10:24 AM",
          },
          {
            text: "Definitely! Where are you thinking?",
            mine: true,
            time: "10:26 AM",
          },
          {
            text: "What about this spot? 😍",
            image: "/lake.jpg",
            time: "10:31 AM",
            reaction: "❤️",
          },
          {
            text: "Wow, that looks amazing! Let’s do it 🙌",
            mine: true,
            time: "10:34 AM",
          },
          {
            text: "Saturday at 8? I’ll pick you up.",
            mine: true,
            time: "10:35 AM",
          },
          { text: String(text), time: String(time) },
        ]
      : [
          {
            text: String(text),
            time: String(time),
            mine: id === 5 || id === 6,
          },
        ],
}));
