// public/labs/catalog.js — every virtual lab. To add one: add a line here and a file next to it.
// A lab file exports default function (world, ui) and returns { update(dt), dispose? }.
export const LABS = [
  { id: "cell", title: "Inside the animal cell", subject: "Biology", icon: "🧫", color: "#0f9d58", minutes: 10,
    about: "Shrink down and fly through a living cell. Go inside the nucleus and find every organelle.",
    load: () => import("./cell.js") },
  { id: "pendulum", title: "Simple pendulum", subject: "Physics", icon: "⏱️", color: "#4338ca", minutes: 15,
    about: "Walk to the bench, time the swings, plot a graph and measure gravity yourself, on Earth or the Moon.",
    load: () => import("./pendulum.js") },
];
export const getLab = (id) => LABS.find((l) => l.id === id) || null;
