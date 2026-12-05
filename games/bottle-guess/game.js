(() => {
  const colors = [
    { name: "红", paint: "#ff7889" },
    { name: "橙", paint: "#ffab65" },
    { name: "黄", paint: "#fbe06d" },
    { name: "绿", paint: "#83dc8d" },
    { name: "青", paint: "#59e2df" },
    { name: "蓝", paint: "#80a8ff" },
    { name: "紫", paint: "#c497ff" },
    { name: "粉", paint: "#ff9ed7" },
  ];
  const levels = [3, 4, 5, 6, 7, 8];
  const elements = Object.fromEntries([
    "free-mode", "challenge-mode", "count-picker", "bottle-count", "stage-label", "restart",
    "timer", "rounds", "last-score", "placement", "rack", "hand", "hand-title", "clear", "shuffle", "submit",
    "feedback", "win-panel", "win-title", "win-summary", "next", "empty-history", "history",
  ].map((id) => [id, document.getElementById(id)]));

  let mode = "free";
  let level = 0;
  let totalTime = 0;
  let totalRounds = 0;
  let round;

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
      bottle.textContent = color.name;
    } else {
      bottle.classList.add("empty-bottle");
    }
    return bottle;
  }

  function makeTile(label, action) {
    const button = document.createElement("button");
    button.className = "bottle-tile";
    button.type = "button";
    const caption = document.createElement("span");
    caption.className = "tile-caption";
    caption.textContent = label;
    caption.setAttribute("aria-hidden", "true");
    button.append(makeBottle(null), caption);
    button.addEventListener("click", action);
    return button;
  }

  function updateBoard() {
    const locked = round.finishedAt !== null;
    const placed = round.guess.filter(Boolean).length;
    const full = placed === round.hand.length;
    for (const [index, button] of round.rackTiles.entries()) {
      const color = round.guess[index];
      button.firstElementChild.replaceWith(makeBottle(color));
      button.setAttribute("aria-label", `位置 ${index + 1}，${color ? `${color.name}色瓶` : "空位"}`);
      button.setAttribute("aria-pressed", String(round.selection?.slot === index));
      button.disabled = locked;
    }
    for (const [index, button] of round.handTiles.entries()) {
      const color = round.hand[index];
      const inRack = round.guess.includes(color);
      button.classList.toggle("in-rack", inRack);
      button.setAttribute("aria-pressed", String(round.selection?.color === color));
      button.disabled = inRack || locked;
    }
    elements.placement.textContent = `已放 ${placed} / ${round.hand.length}`;
    elements.hand.hidden = full;
    elements["hand-title"].hidden = full;
    elements.submit.disabled = !full || locked;
    elements.shuffle.disabled = locked;
    elements.clear.disabled = (placed === 0 && round.selection === null) || locked;
  }

  function startRound(focusHand = false) {
    const count = mode === "challenge" ? levels[level] : Number(elements["bottle-count"].value);
    const available = colors.slice(0, count);
    round = {
      answer: shuffled(available),
      hand: shuffled(available),
      guess: Array(count).fill(null),
      selection: null,
      attempts: 0,
      startedAt: null,
      finishedAt: null,
    };
    round.rackTiles = available.map((_, index) => makeTile(String(index + 1), () => chooseSlot(index)));
    round.handTiles = round.hand.map((color) => {
      const button = makeTile(`${color.name}色`, () => chooseBottle(color));
      button.setAttribute("aria-label", `${color.name}色瓶`);
      button.firstElementChild.replaceWith(makeBottle(color));
      return button;
    });
    for (const [grid, tiles] of [[elements.rack, round.rackTiles], [elements.hand, round.handTiles]]) {
      grid.style.setProperty("--bottle-count", count);
      grid.style.setProperty("--compact-count", Math.min(count, 4));
      grid.replaceChildren(...tiles);
    }

    const challenge = mode === "challenge";
    elements["free-mode"].setAttribute("aria-pressed", String(!challenge));
    elements["challenge-mode"].setAttribute("aria-pressed", String(challenge));
    elements["count-picker"].hidden = challenge;
    elements["stage-label"].hidden = !challenge;
    elements["stage-label"].textContent = challenge ? `第 ${level + 1} / ${levels.length} 关` : "";
    elements.restart.textContent = challenge ? "重开闯关" : "开新局";
    elements.rounds.textContent = "0";
    elements["last-score"].textContent = "—";
    elements.history.replaceChildren();
    elements["empty-history"].hidden = false;
    elements["win-panel"].hidden = true;
    elements.feedback.textContent = "放满所有位置后，就能确认这一轮。";
    updateBoard();
    updateTimer();
    if (focusHand) round.handTiles[0].focus();
  }

  function startGame(nextMode, focusHand = false) {
    mode = nextMode;
    level = 0;
    totalTime = 0;
    totalRounds = 0;
    startRound(focusHand);
  }

  function beginTimer() {
    round.startedAt ??= performance.now();
  }

  function chooseBottle(color) {
    beginTimer();
    round.selection = round.selection?.color === color ? null : { color };
    updateBoard();
    if (round.selection) {
      elements.feedback.textContent = `已选${color.name}色瓶，请选择一个位置。`;
      const empty = round.guess.indexOf(null);
      round.rackTiles[empty].focus();
    } else {
      elements.feedback.textContent = "已取消选择。";
    }
  }

  function chooseSlot(index) {
    const selection = round.selection;
    const current = round.guess[index];
    if (selection?.color) {
      round.guess[index] = selection.color;
      round.selection = null;
      elements.feedback.textContent = `已将${selection.color.name}色瓶放在位置 ${index + 1}。`;
    } else if (selection?.slot === index) {
      round.selection = null;
      elements.feedback.textContent = "已取消选择。";
    } else if (selection) {
      round.guess[index] = round.guess[selection.slot];
      round.guess[selection.slot] = current;
      round.selection = null;
      elements.feedback.textContent = current ? "已交换两个瓶子。" : `已移到位置 ${index + 1}。`;
    } else if (current) {
      round.selection = { slot: index };
      elements.feedback.textContent = `已选位置 ${index + 1} 的${current.name}色瓶，请选择另一个位置。`;
    } else {
      elements.feedback.textContent = "请先从手中选一个瓶子。";
    }
    updateBoard();
  }

  function addHistory(correct) {
    const row = document.createElement("li");
    const header = document.createElement("div");
    header.className = "history-row-title";
    const label = document.createElement("span");
    label.textContent = `第 ${round.attempts} 轮`;
    const score = document.createElement("strong");
    score.textContent = `放对 ${correct} / ${round.hand.length}`;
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
    if (round.finishedAt !== null || round.guess.includes(null)) return;
    const correct = round.guess.filter((color, index) => color === round.answer[index]).length;
    round.attempts++;
    round.selection = null;
    elements.rounds.textContent = round.attempts;
    elements["last-score"].textContent = `${correct} / ${round.hand.length}`;
    addHistory(correct);

    if (correct === round.hand.length) {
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

  elements["free-mode"].addEventListener("click", () => {
    if (mode !== "free") startGame("free");
  });
  elements["challenge-mode"].addEventListener("click", () => {
    if (mode !== "challenge") startGame("challenge");
  });
  elements.restart.addEventListener("click", () => startGame(mode));
  elements.clear.addEventListener("click", () => {
    round.guess.fill(null);
    round.selection = null;
    elements.feedback.textContent = "瓶子已放回手中。";
    updateBoard();
    round.handTiles[0].focus();
  });
  elements.shuffle.addEventListener("click", () => {
    beginTimer();
    round.guess = shuffled(round.hand);
    round.selection = null;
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
