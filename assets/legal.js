// Preenche, nas páginas legais, quem responde pelos dados e o e-mail de
// contato. Os dois vêm de assets/config.js; nada é lido da URL.
(function (global) {
  "use strict";

  var EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

  function fill(doc, config) {
    var legal = (config && config.legal) || {};
    var controller = typeof legal.controller === "string" ? legal.controller.trim() : "";
    var contact = typeof legal.contact === "string" ? legal.contact.trim() : "";
    if (!EMAIL.test(contact)) contact = "";

    var slots = doc.querySelectorAll("[data-legal]");
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var kind = slot.getAttribute("data-legal");
      slot.textContent = "";
      if (kind === "controller") {
        slot.textContent = controller || "a definir";
      } else if (kind === "contact") {
        if (contact) {
          var link = doc.createElement("a");
          link.href = "mailto:" + contact;
          link.textContent = contact;
          slot.appendChild(link);
        } else {
          slot.textContent = "a definir";
        }
      }
    }

    var subject = doc.querySelectorAll("[data-legal-mailto]");
    for (var j = 0; j < subject.length; j++) {
      var el = subject[j];
      if (contact) {
        el.href = "mailto:" + contact + "?subject=" + encodeURIComponent(el.getAttribute("data-legal-mailto"));
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    }

    var missing = doc.querySelector("[data-legal-missing]");
    if (missing) missing.hidden = Boolean(controller && contact);
  }

  global.GatherBuddyLegal = { fill: fill };
  if (global.document) fill(global.document, global.GatherBuddyConfig);
})(typeof window !== "undefined" ? window : this);
