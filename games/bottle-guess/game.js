(() => {
  const colors = [
    { name: "红", paint: "#e82d49", label: "ribbon" },
    { name: "橙", paint: "#e9711f", label: "citrus" },
    { name: "黄", paint: "#eac249", label: "sun" },
    { name: "绿", paint: "#168945", label: "citrus" },
    { name: "青", paint: "#13a4a0", label: "ribbon" },
    { name: "蓝", paint: "#1670bb", label: "target" },
    { name: "紫", paint: "#783cd8", label: "bubbles" },
    { name: "粉", paint: "#da5ca6", label: "bubbles" },
  ];
  const levels = [3, 4, 5, 6, 7, 8];
  const elements = Object.fromEntries([
    "open-settings", "settings", "history-panel", "score-badge",
    "free-mode", "challenge-mode", "count-picker", "bottle-count", "stage-label", "restart",
    "timer", "rounds", "last-score", "answer", "rack", "shuffle", "submit",
    "feedback", "win-panel", "win-title", "win-summary", "next", "empty-history", "history",
  ].map((id) => [id, document.getElementById(id)]));

  let mode = "free";
  let level = 0;
  let totalTime = 0;
  let totalRounds = 0;
  let round;
  let drag = null;
  let blockClick = false;

  function shuffled(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const index = Math.floor(Math.random() * (i + 1));
      [result[i], result[index]] = [result[index], result[i]];
    }
    return result;
  }

  function formatTime(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    return [Math.floor(seconds / 60), seconds % 60]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  }

  function elapsed() {
    if (round.startedAt === null) return 0;
    return (round.finishedAt ?? performance.now()) - round.startedAt;
  }

  function updateTimer() {
    const time = formatTime(elapsed());
    if (elements.timer.textContent !== time) elements.timer.textContent = time;
  }

  function makeBottle(color) {
    const bottle = document.createElement("span");
    bottle.className = "bottle";
    bottle.setAttribute("aria-hidden", "true");
    if (color) {
      bottle.style.setProperty("--paint", color.paint);
      bottle.classList.add(`label-${color.label}`);
      const label = document.createElement("span");
      label.className = "can-label";
      label.textContent = color.name;
      bottle.append(label);
    } else {
      bottle.classList.add("mystery-can");
      bottle.textContent = "?";
    }
    return bottle;
  }

  function makeTile(index, mystery = false) {
    const tile = document.createElement(mystery ? "div" : "button");
    tile.className = "bottle-tile";
    const caption = document.createElement("span");
    caption.className = "tile-caption";
    caption.textContent = String(index + 1);
    caption.setAttribute("aria-hidden", "true");
    tile.append(makeBottle(null), caption);
    if (!mystery) {
      tile.type = "button";
      tile.dataset.slot = index;
      tile.addEventListener("click", (event) => {
        if (!blockClick || event.detail === 0) chooseSlot(index);
      });
    }
    return tile;
  }

  function updateBoard() {
    const locked = round.finishedAt !== null;
    for (const [index, button] of round.rackTiles.entries()) {
      const color = round.guess[index];
      if (locked) elements.answer.children[index].firstElementChild.replaceWith(makeBottle(round.answer[index]));
      button.firstElementChild.replaceWith(makeBottle(color));
      button.setAttribute("aria-label", `位置 ${index + 1}，${color.name}色罐`);
      button.setAttribute("aria-pressed", String(round.selectedSlot === index));
      button.disabled = locked;
    }
    elements.submit.disabled = locked;
    elements.shuffle.disabled = locked;
  }

  function startRound(focusRack = false) {
    clearDrag();
    const count = mode === "challenge" ? levels[level] : Number(elements["bottle-count"].value);
    const available = colors.slice(0, count);
    round = {
      answer: shuffled(available),
      guess: shuffled(available),
      selectedSlot: null,
      attempts: 0,
      startedAt: null,
      finishedAt: null,
    };
    round.rackTiles = available.map((_, index) => makeTile(index));
    elements.rack.closest(".cabinet").style.setProperty("--bottle-count", count);
    elements.answer.replaceChildren(...available.map((_, index) => makeTile(index, true)));
    elements.rack.replaceChildren(...round.rackTiles);

    const challenge = mode === "challenge";
    elements["free-mode"].setAttribute("aria-pressed", String(!challenge));
    elements["challenge-mode"].setAttribute("aria-pressed", String(challenge));
    elements["count-picker"].hidden = challenge;
    elements["stage-label"].textContent = challenge ? `第 ${level + 1} / ${levels.length} 关` : "自由模式";
    elements.restart.textContent = challenge ? "重开闯关" : "开新局";
    elements.rounds.textContent = "0";
    elements["score-badge"].hidden = true;
    elements["history-panel"].open = false;
    elements.history.replaceChildren();
    elements["empty-history"].hidden = false;
    elements["win-panel"].hidden = true;
    elements.feedback.textContent = "猜出上排罐子的正确顺序";
    updateBoard();
    updateTimer();
    if (focusRack) round.rackTiles[0].focus();
  }

  function startGame(nextMode, focusRack = false) {
    mode = nextMode;
    level = 0;
    totalTime = 0;
    totalRounds = 0;
    startRound(focusRack);
  }

  function beginTimer() {
    round.startedAt ??= performance.now();
  }

  function chooseSlot(index) {
    beginTimer();
    if (round.selectedSlot === index) {
      round.selectedSlot = null;
      elements.feedback.textContent = "已取消选择。";
    } else if (round.selectedSlot !== null) {
      swapSlots(round.selectedSlot, index);
      return;
    } else {
      round.selectedSlot = index;
      elements.feedback.textContent = `已选位置 ${index + 1} 的${round.guess[index].name}色罐，请选择另一个彩罐。`;
    }
    updateBoard();
  }

  function swapSlots(from, to) {
    [round.guess[from], round.guess[to]] = [round.guess[to], round.guess[from]];
    round.selectedSlot = null;
    elements.feedback.textContent = `已交换位置 ${from + 1} 和 ${to + 1}。`;
    updateBoard();
  }

  function dropTarget(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-slot]");
    return target && elements.rack.contains(target) ? target : null;
  }

  function clearDrag() {
    if (!drag) return;
    const { pointerId, source, target, ghost } = drag;
    drag = null;
    source.classList.remove("drag-source");
    target?.classList.remove("drop-target");
    ghost?.remove();
    if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
  }

  elements.rack.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0 || round.finishedAt !== null) return;
    blockClick = false;
    const source = event.target.closest("[data-slot]");
    if (!source) return;
    const can = source.firstElementChild.getBoundingClientRect();
    source.setPointerCapture(event.pointerId);
    drag = {
      pointerId: event.pointerId,
      source,
      startX: event.clientX,
      startY: event.clientY,
      can,
      target: null,
      ghost: null,
    };
  });

  window.addEventListener("pointermove", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const { source, can, startX, startY } = drag;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!drag.ghost) {
      if (Math.hypot(dx, dy) < 6) return;
      beginTimer();
      blockClick = true;
      drag.ghost = source.firstElementChild.cloneNode(true);
      drag.ghost.classList.add("drag-ghost");
      drag.ghost.style.width = `${can.width}px`;
      drag.ghost.style.height = `${can.height}px`;
      document.body.append(drag.ghost);
      source.classList.add("drag-source");
    }
    drag.ghost.style.transform = `translate3d(${can.left + dx}px, ${can.top + dy}px, 0)`;
    const target = dropTarget(event);
    const nextTarget = target === source ? null : target;
    if (nextTarget !== drag.target) {
      drag.target?.classList.remove("drop-target");
      drag.target = nextTarget;
      nextTarget?.classList.add("drop-target");
    }
  });

  window.addEventListener("pointerup", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const { source, ghost } = drag;
    const target = ghost ? dropTarget(event) : null;
    clearDrag();
    if (target && source !== target) swapSlots(Number(source.dataset.slot), Number(target.dataset.slot));
  });

  function cancelDrag(event) {
    if (drag?.pointerId === event.pointerId) clearDrag();
  }

  window.addEventListener("pointercancel", cancelDrag);
  elements.rack.addEventListener("lostpointercapture", (event) => {
    if (event.target === drag?.source) cancelDrag(event);
  });
  window.addEventListener("blur", clearDrag);

  function addHistory(correct) {
    const row = document.createElement("li");
    const header = document.createElement("div");
    header.className = "history-row-title";
    const label = document.createElement("span");
    label.textContent = `第 ${round.attempts} 轮`;
    const score = document.createElement("strong");
    score.textContent = `放对 ${correct} / ${round.guess.length}`;
    header.append(label, score);
    const order = document.createElement("div");
    order.className = "history-order";
    for (const color of round.guess) {
      const chip = document.createElement("span");
      chip.style.setProperty("--paint", color.paint);
      chip.textContent = color.name;
      order.append(chip);
    }
    row.append(header, order);
    elements.history.prepend(row);
    elements["empty-history"].hidden = true;
  }

  function submitGuess() {
    if (round.finishedAt !== null || drag) return;
    beginTimer();
    const correct = round.guess.filter((color, index) => color === round.answer[index]).length;
    round.attempts++;
    round.selectedSlot = null;
    elements.rounds.textContent = round.attempts;
    elements["last-score"].textContent = correct;
    elements["score-badge"].hidden = false;
    addHistory(correct);

    if (correct === round.guess.length) {
      round.finishedAt = performance.now();
      updateTimer();
      totalTime += elapsed();
      totalRounds += round.attempts;
      const finalLevel = mode === "challenge" && level === levels.length - 1;
      elements.feedback.textContent = "所有位置都放对了！";
      elements["win-title"].textContent = finalLevel ? "全部关卡挑战成功" : "挑战成功";
      let summary = `本局耗时 ${formatTime(elapsed())}，用了 ${round.attempts} 轮。`;
      if (finalLevel) summary += ` 全部关卡共耗时 ${formatTime(totalTime)}，用了 ${totalRounds} 轮。`;
      elements["win-summary"].textContent = summary;
      elements.next.textContent = mode === "free" ? "再玩一局" : finalLevel ? "再闯一次" : "下一关";
      elements["win-panel"].hidden = false;
    } else {
      elements.feedback.textContent = `第 ${round.attempts} 轮放对 ${correct} 个位置。调整顺序再试一次。`;
    }
    updateBoard();
    if (round.finishedAt !== null) elements.next.focus();
  }

  elements["open-settings"].addEventListener("click", (event) => {
    event.currentTarget.focus();
    elements.settings.showModal();
  });
  elements["free-mode"].addEventListener("click", () => {
    if (mode !== "free") startGame("free");
  });
  elements["challenge-mode"].addEventListener("click", () => {
    if (mode !== "challenge") startGame("challenge");
    elements.settings.close();
  });
  elements.restart.addEventListener("click", () => {
    startGame(mode);
    elements.settings.close();
  });
  elements.shuffle.addEventListener("click", () => {
    if (drag) return;
    beginTimer();
    const previous = round.guess;
    round.guess = shuffled(previous);
    if (round.guess.every((color, index) => color === previous[index])) {
      [round.guess[0], round.guess[1]] = [round.guess[1], round.guess[0]];
    }
    round.selectedSlot = null;
    elements.feedback.textContent = "已随机摆放，可以调整顺序或确认。";
    updateBoard();
  });
  elements.submit.addEventListener("click", submitGuess);
  elements.next.addEventListener("click", () => {
    if (mode === "challenge" && level < levels.length - 1) {
      level++;
      startRound(true);
    } else {
      startGame(mode, true);
    }
  });

  startGame("free");
  window.setInterval(updateTimer, 250);
})();
