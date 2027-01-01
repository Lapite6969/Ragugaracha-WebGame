(() => {
  const dialog = document.getElementById("businessInfoDialog");
  const body = document.getElementById("businessInfoDialogBody");
  const openButton = document.getElementById("businessInfoOpen");
  const closeButton = document.getElementById("businessInfoDialogClose");
  if (!dialog || !body || !openButton || !closeButton) return;
  const wordsOf = (topic) => document.getElementById(`businessTopic-${topic}`)?.content.cloneNode(true) || "";

  openButton.addEventListener("click", (event) => {
    event.preventDefault();
    body.replaceChildren(wordsOf("company"));
    dialog.querySelectorAll("[data-business-topic]").forEach((place) => place.replaceChildren(wordsOf(place.dataset.businessTopic)));
    dialog.querySelectorAll("details").forEach((item) => { item.open = false; });
    dialog.showModal();
    closeButton.focus({ preventScroll: true });
  });

  // 에셋 출처는 다른 창으로 뜨므로 이 창을 먼저 닫는다.
  document.getElementById("creditsButton")?.addEventListener("click", () => dialog.close());
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
})();
