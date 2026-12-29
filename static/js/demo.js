"use strict";

// GitHub Pages cannot run Flask, so this demo answers the /members requests
// in the browser and saves to localStorage. The real API is in app.py on main.
(() => {
  const KEY = "team-availability-demo";
  const SAMPLE = [
    ["Aisha Sharma", "UI/UX Designer", true],
    ["Rahul Verma", "Frontend Developer", true],
    ["Priya Patel", "Backend Developer", false],
    ["Arjun Mehta", "Full Stack Developer", true],
    ["Neha Singh", "Project Manager", true],
    ["Rohan Shah", "Python Developer", false],
    ["Sneha Joshi", "Graphic Designer", true],
    ["Karan Gupta", "Database Administrator", false],
  ].map(([name, role, available], i) => ({ id: i + 1, name, role, available }));

  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(saved) ? saved : SAMPLE;
    } catch {
      return SAMPLE;
    }
  };
  const reply = (data, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json" },
  });

  const realFetch = window.fetch.bind(window);
  window.fetch = async (path, options = {}) => {
    const match = /^\/members(?:\/(\d+))?$/.exec(path);
    if (!match) return realFetch(path, options);
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!navigator.onLine) throw new TypeError("Offline");

    const members = read();
    if (!match[1]) return reply(members);
    const member = members.find((m) => m.id === Number(match[1]));
    if (!member) return reply({ error: "Member not found." }, 404);
    member.available = JSON.parse(options.body).available;
    try {
      localStorage.setItem(KEY, JSON.stringify(members));
    } catch {
      return reply({ error: "This browser is blocking saved data." }, 500);
    }
    return reply(member);
  };
})();
