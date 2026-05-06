const EVENT_META = {
  order:     { icon: "🛒", label: "Order"     },
  complaint: { icon: "⚠️", label: "Complaint" },
  address:   { icon: "📍", label: "Address"   },
};

function _escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function showEventCard(candidate) {
  const content = document.getElementById("wa-sb-content");
  if (!content) return;

  // Remove any existing card before showing a new one
  content.querySelector(".wa-event-card")?.remove();

  const { icon, label } = EVENT_META[candidate.type] || { icon: "?", label: candidate.type };

  const card = document.createElement("div");
  card.className = "wa-event-card";
  card.innerHTML = `
    <div class="wa-ec-header">
      <span class="wa-ec-icon">${icon}</span>
      <span class="wa-ec-title">Looks like a <strong>${label}</strong></span>
    </div>
    <pre class="wa-ec-snippet">${_escapeHtml(candidate.snippet)}</pre>
    <div class="wa-ec-actions">
      <button class="wa-ec-btn wa-ec-add">Add</button>
      <button class="wa-ec-btn wa-ec-edit">Edit</button>
      <button class="wa-ec-btn wa-ec-ignore">Ignore</button>
    </div>
  `;

  content.insertBefore(card, content.firstChild);

  card.querySelector(".wa-ec-add").addEventListener("click", () => {
    card.remove();
    setSidebarPanel(candidate.type, { sender: candidate.chatName });
  });

  card.querySelector(".wa-ec-edit").addEventListener("click", () => {
    card.remove();
    setSidebarPanel(candidate.type, { sender: candidate.chatName });
  });

  card.querySelector(".wa-ec-ignore").addEventListener("click", () => {
    card.remove();
  });
}
