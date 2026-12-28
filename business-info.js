(() => {
  const dialog = document.getElementById("businessInfoDialog");
  const title = document.getElementById("businessInfoDialogTitle");
  const body = document.getElementById("businessInfoDialogBody");
  const closeButton = document.getElementById("businessInfoDialogClose");
  if (!dialog || !title || !body || !closeButton) return;

  document.querySelectorAll("[data-business-topic]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const template = document.getElementById(`businessTopic-${link.dataset.businessTopic}`);
      if (!template) return;
      title.textContent = link.textContent.trim();
      body.replaceChildren(template.content.cloneNode(true));
      dialog.showModal();
      closeButton.focus({ preventScroll: true });
    });
  });

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
})();
