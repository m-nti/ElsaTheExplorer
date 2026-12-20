<script lang="ts">
  import { flushSync } from "svelte";
  import PackCard from "$lib/components/PackCard.svelte";
  import type { CardFaceModel } from "$lib/domain/card";
  import {
    cameraFrame,
    type CameraFrame,
  } from "$lib/domain/pack-camera";
  import { revealClock } from "$lib/domain/pack-clock";
  import {
    cardSettled,
    dollyStarted,
    initialPackState,
    pullbackEnded,
    skipPack,
    type PackSkipResult,
    type PackState,
  } from "$lib/domain/pack-reveal";
  import { revealAnnouncement, skipAnnouncement, summaryAnnouncement } from "$lib/domain/pack-copy";
  import { rovingTarget, type RovingKey } from "$lib/domain/pack-nav";
  import { motion } from "$lib/a11y/motion.svelte";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { collection } from "$lib/stores/collection.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    readonly cards: readonly CardFaceModel[];
    readonly open: boolean;
    readonly run: number;
    readonly onactivate: (model: CardFaceModel, origin: HTMLElement) => void;
    readonly onclose: (result: PackSkipResult, reopening: boolean) => void;
    readonly onanother: () => void;
    readonly oncollection: () => void;
  }

  let {
    cards,
    open,
    run,
    onactivate,
    onclose,
    onanother,
    oncollection,
  }: Props = $props();

  type CellState = "hidden" | "entering" | "shown";
  type CameraMode = "initial" | "focus" | "pullback" | "settled";

  const OVERVIEW: CameraFrame = { tx: 0, ty: 0, scale: 1 };

  let dialog = $state<HTMLDialogElement | null>(null);
  let stageEl = $state<HTMLElement | null>(null);
  let worldEl = $state<HTMLElement | null>(null);
  let reveal = $state<PackState>({ phase: "revealing", focus: 0, revealed: 0 });
  let entering = $state(-1);
  let roving = $state(0);
  let frame = $state<CameraFrame>(OVERVIEW);
  let cameraMode = $state<CameraMode>("initial");
  /** One measured focus frame per card; measured once, before the sequence. */
  let focusFrames: CameraFrame[] = [];
  /** t = 0 of the reveal clock, and the measured first-beat latency. */
  let revealStart = 0;
  let startLag = 0;
  /** The one close result shared by the reducer, `onclose` and `pack:closed`. */
  let lastResult: PackSkipResult = { ids: [], count: 0, skippedMidReveal: false };
  /** Set by the footer; the reopen waits for the native close to finish. */
  let pendingReopen = false;
  /** The run whose close was requested; a close for any other run is stale. */
  let closingRun = -1;

  const clock = $derived(revealClock(cards.length));
  const settled = $derived(reveal.phase === "settled");
  const counter = $derived(
    i18n.format("pack.count", {
      i: String(settled ? cards.length : reveal.focus + 1),
      n: String(cards.length),
    }),
  );

  const timers: ReturnType<typeof setTimeout>[] = [];

  function setTimer(action: () => void, delay: number): void {
    const id = setTimeout(() => {
      const index = timers.indexOf(id);
      if (index >= 0) timers.splice(index, 1);
      action();
    }, delay);
    timers.push(id);
  }

  function clearTimers(): void {
    for (const id of timers) clearTimeout(id);
    timers.length = 0;
  }

  /** One geometry batch after the dialog opens; never another during a beat. */
  function measure(): void {
    const stage = stageEl;
    const world = worldEl;
    if (!stage || !world) return;
    const stageBox = stage.getBoundingClientRect();
    const worldBox = world.getBoundingClientRect();
    const origin = {
      x: worldBox.left - stageBox.left,
      y: worldBox.top - stageBox.top,
    };
    const cardEls = [...world.querySelectorAll<HTMLElement>(".pack-card")];
    focusFrames = cardEls.map((element) => {
      const rect = element.getBoundingClientRect();
      return cameraFrame(
        { width: stageBox.width, height: stageBox.height },
        {
          x: rect.left - worldBox.left,
          y: rect.top - worldBox.top,
          width: rect.width,
          height: rect.height,
        },
        undefined,
        origin,
      );
    });
  }

  function cellState(index: number): CellState {
    if (index < reveal.revealed) return "shown";
    if (reveal.phase === "revealing" && index === entering) return "entering";
    return "hidden";
  }

  /**
   * WebKit can drop the `animationend` for a cell moving under the camera.
   * The composed clock is the authority for the beat: a timer at each §10.1
   * settle catches up any card whose event was lost, in reveal order, and the
   * animation end only accelerates it.
   */
  const SETTLE_GRACE_MS = 0;

  function settleDue(): void {
    if (reveal.phase !== "revealing") return;
    const elapsed = performance.now() - revealStart;
    while (reveal.phase === "revealing" && reveal.revealed < cards.length) {
      const index = reveal.revealed;
      if (elapsed < clock.settle[index]! + SETTLE_GRACE_MS) return;
      settle(index);
    }
  }

  function cardTabindex(index: number): 0 | -1 {
    return settled && index === roving ? 0 : -1;
  }

  function tileDelay(index: number): string {
    const offset = clock.tileStart - clock.pullbackStart;
    return `--tile-delay: calc(${offset}ms + ${index} * var(--elsa-stagger-tile));`;
  }

  $effect(() => {
    const node = dialog;
    if (!node) return;
    if (open && !node.open) {
      // ADR-0010 §1: the opening line is written while the region is still
      // document-level and live — before `showModal()`, in the same task.
      if (!motion.reduce) announcer.say(i18n.t("live.pack.open"));
      node.showModal();
      node.focus();
      announcer.follow(node);
      // Read `run` so a restart resets the shell.
      node.dataset.run = String(run);
      closingRun = -1;

      clearTimers();
      entering = -1;
      startLag = 0;
      frame = OVERVIEW;
      cameraMode = "initial";
      reveal = initialPackState(cards.length, motion.reduce);

      if (motion.reduce) {
        // The reduced-motion frame is the pull-back's final frame at first
        // paint, not a stripped theatre (ADR-0010 §4, motion-sheet §5).
        flushSync(() => {
          reveal = initialPackState(cards.length, true);
          roving = 0;
        });
        const ids = cards.map((card) => card.id);
        collection.markSeenBatch(ids);
        document.dispatchEvent(
          new CustomEvent("pack:reveal-complete", {
            detail: { ids, revealed: cards.length },
          }),
        );
        document.dispatchEvent(
          new CustomEvent("pack:pullback-complete", { detail: { focus: null } }),
        );
        // The summary alone: an opening line would be replaced in the same
        // frame, and §12 gives reduced motion only the haul sentence.
        announcer.say(summaryAnnouncement(cards.map((card) => card.name), i18n.locale));
        stageEl?.querySelector<HTMLElement>(".pack-card")?.focus();
        return;
      }

      // Reset the camera before measuring, then start the beats on the next
      // frame so a reopened pack measures its untransformed grid.
      requestAnimationFrame(() => {
        if (!node.open) return;
        measure();
        flushSync(() => {
          cameraMode = "initial";
          frame = focusFrames[0] ?? OVERVIEW;
        });
        revealStart = performance.now();
        arriveCamera(0);
        entering = 0;
        for (const at of clock.settle) {
          setTimer(settleDue, at + SETTLE_GRACE_MS);
        }
      });
    } else if (!open && node.open) {
      closingRun = run;
      node.close();
    }
  });

  $effect(() => {
    const node = dialog;
    const activeRun = run;
    if (!node) return;
    const handleClose = (): void => {
      // A close event from run N can land after run N+1 has already called
      // `showModal()` (the native close is a queued task). Only the run whose
      // close was requested may end; any other event is stale. WebKit reports
      // `dialog.open` differently at event time, so the run id is the guard.
      if (closingRun !== activeRun) return;
      closingRun = -1;
      clearTimers();
      announcer.release();
      const reopening = pendingReopen;
      pendingReopen = false;
      onclose(lastResult, reopening);
      if (reopening) {
        // The close is complete; only now may the next run open.
        queueMicrotask(() => onanother());
      }
    };
    node.addEventListener("close", handleClose);
    const handleCancel = (event: Event): void => {
      // Escape is the deliberate skip; close through the one result path so the
      // polite line is written before the dialog goes away.
      event.preventDefault();
      closeWithResult();
    };
    node.addEventListener("cancel", handleCancel);
    return () => {
      node.removeEventListener("close", handleClose);
      node.removeEventListener("cancel", handleCancel);
    };
  });

  function settle(index: number): void {
    const card = cards[index];
    if (!card) return;
    // The clock's settle must not outrun the camera. On a slow frame the dolly
    // timer can be late while the settle timer is due; advance the focus (and
    // apply its solved frame) first, so `card-landed` is never measured against
    // the previous card's camera.
    while (reveal.phase === "revealing" && reveal.focus < index) {
      const before = reveal.focus;
      dolly();
      if (reveal.focus === before) break;
    }
    if (index === 0) ensureRevealStart();
    const next = cardSettled(reveal, cards.length);
    // Flush the shown state before the event: the cell leaves its 6 % entrance
    // transform in this frame, so the measured photo rect is the final layout.
    flushSync(() => {
      reveal = next;
    });
    // A slow engine can reach the clock's settle while the entrance is still
    // running. The beat is over: finish the entrance so the card's final rect
    // is the one the camera solved against.
    const cell = worldEl?.querySelector<HTMLElement>(
      `.pack-stage__cell[data-index="${index}"]`,
    );
    for (const animation of cell?.getAnimations() ?? []) {
      if (animation.playState !== "running") continue;
      try {
        animation.finish();
      } catch {
        // A cancelled animation needs no finish; the state still settles.
      }
    }
    // The beat's frame is the solved focus frame even if the renderer's camera
    // timer is late under load; the photo-anchor contract holds at the settle.
    arriveCamera(index);

    document.dispatchEvent(
      new CustomEvent("pack:card-landed", {
        detail: { index, rarity: card.rarity, settledAt: performance.now() },
      }),
    );
    announcer.say(revealAnnouncement(index, cards.length, card, i18n.locale));

    if (next.phase === "pulling-back") {
      const ids = cards.map((entry) => entry.id);
      // One batch, at the last settle, before the camera moves (§8, §9).
      collection.markSeenBatch(ids);
      document.dispatchEvent(
        new CustomEvent("pack:reveal-complete", {
          detail: { ids, revealed: cards.length },
        }),
      );
      startPullback();
      return;
    }

    // Only the first dolly is scheduled from the settle; later ones follow the
    // clock's own interval, so a slow frame cannot stretch the 3.2 s gate.
    if (index === 0) {
      // The first beat's start latency is the harness's, not the clock's: the
      // card animation and the event delivery each cost a frame or two. Measure
      // it once and subtract it from the hold and the next hand-off, so the
      // composed clock — not the renderer — decides when the beat ends.
      startLag = Math.max(0, performance.now() - (revealStart + clock.settle[0]!));
      scheduleDolly();
    }
  }

  function scheduleDolly(): void {
    setTimer(() => {
      if (reveal.phase !== "revealing") return;
      dolly();
    }, Math.max(0, clock.dolly[0]! - clock.settle[0]! - startLag));
  }

  function dolly(): void {
    const advanced = dollyStarted(reveal, cards.length);
    if (advanced.focus === reveal.focus) return;
    flushSync(() => {
      reveal = advanced;
      cameraMode = "focus";
      frame = focusFrames[advanced.focus] ?? OVERVIEW;
    });
    // The camera gets its token duration even if the renderer started late; at
    // the clock's arrival time the world is finished to the solved frame, so the
    // arrival contract does not depend on a transition event WebKit may drop.
    const arrivalWait = Math.max(
      0,
      clock.cameraArrival[advanced.focus]! - (performance.now() - revealStart),
    );
    setTimer(() => arriveCamera(advanced.focus), arrivalWait);
    const handOff = Math.max(
      0,
      clock.enter[advanced.focus]! - clock.dolly[advanced.focus - 1]! - startLag,
    );
    setTimer(() => {
      if (reveal.phase !== "revealing") return;
      flushSync(() => {
        entering = advanced.focus;
      });
    }, handOff);
    if (advanced.focus < cards.length - 1) {
      // The clock, not the renderer: keep the next dolly on the composed
      // interval so a slow frame cannot stretch the 3.2 s gate.
      const interval = clock.dolly[advanced.focus]! - clock.dolly[advanced.focus - 1]!;
      setTimer(() => {
        if (reveal.phase !== "revealing") return;
        if (reveal.revealed <= reveal.focus) {
          // The current plate has not landed yet; wait, do not jump it.
          setTimer(() => dolly(), 40);
          return;
        }
        dolly();
      }, interval);
    }
  }

  function startPullback(): void {
    clearTimers();
    cameraMode = "pullback";
    frame = OVERVIEW;
    // Anchor the completion to the composed clock, not to when the (possibly
    // late) fourth settle timer actually fired: the 3.2 s gate is absolute.
    // `transitionend` is the second trigger, and `finish` runs once.
    const delay = Math.max(0, clock.pullbackEnd - (performance.now() - revealStart));
    setTimer(finish, delay);
  }

  function finish(): void {
    if (reveal.phase !== "pulling-back") return;
    flushSync(() => {
      reveal = pullbackEnded(reveal);
      cameraMode = "settled";
      roving = 0;
    });
    announcer.say(summaryAnnouncement(cards.map((card) => card.name), i18n.locale));
    stageEl?.querySelector<HTMLElement>(".pack-card")?.focus();
    document.dispatchEvent(
      new CustomEvent("pack:pullback-complete", { detail: { focus: null } }),
    );
  }

  /** Roving arrows only work on the settled grid, never mid-flight. */
  function handleStageKeydown(event: KeyboardEvent): void {
    if (!settled) return;
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") {
      return;
    }
    const cardEls = [...(worldEl?.querySelectorAll<HTMLElement>(".pack-card") ?? [])];
    const first = cardEls[0];
    if (!first) return;
    event.preventDefault();
    // Columns come from the untransformed layout: cards sharing the first
    // card's `offsetTop` are the visual row.
    const columns = cardEls.filter((card) => Math.abs(card.offsetTop - first.offsetTop) <= 1).length;
    roving = rovingTarget(roving, key as RovingKey, cards.length, Math.max(1, columns));
    cardEls[roving]?.focus();
  }

  function handleAnimationEnd(event: AnimationEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const cell = target.closest<HTMLElement>(".pack-stage__cell");
    if (!cell || !worldEl?.contains(cell)) return;
    const index = Number(cell.dataset.index);
    if (!Number.isInteger(index) || index !== reveal.revealed) return;
    if (reveal.phase !== "revealing") return;
    settle(index);
  }

  /** t = 0 for the measured budget is the first card's actual entrance. */
  function handleAnimationStart(event: AnimationEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const cell = target.closest<HTMLElement>(".pack-stage__cell");
    if (cell?.dataset.index !== "0") return;
    if (stageEl === null || stageEl.hasAttribute("data-reveal-start")) return;
    stageEl.setAttribute("data-reveal-start", String(performance.now()));
  }

  // If an engine drops the start event too, the first settle still anchors the
  // measurement at the token's start (settle - cardin).
  function ensureRevealStart(): void {
    if (stageEl && !stageEl.hasAttribute("data-reveal-start")) {
      stageEl.setAttribute("data-reveal-start", String(performance.now() - clock.settle[0]!));
    }
  }

  function handleTransitionEnd(event: TransitionEvent): void {
    if (event.target !== worldEl || event.propertyName !== "transform") return;
    if (cameraMode === "focus") {
      arriveCamera(reveal.focus);
      return;
    }
    if (cameraMode === "pullback") finish();
  }

  /** Finish the camera's token if the renderer lagged, then publish arrival. */
  function arriveCamera(focus: number): void {
    if (reveal.focus !== focus) return;
    for (const animation of worldEl?.getAnimations() ?? []) {
      if (animation.playState !== "running") continue;
      try {
        animation.finish();
      } catch {
        // A cancelled transition needs no finish; the frame is still the target.
      }
    }
    // The clock says the camera has arrived; if the renderer's transition
    // started late, snap to the solved frame instead of publishing an
    // intermediate transform as the arrival.
    flushSync(() => {
      cameraMode = "settled";
    });
  }

  function closeWithResult(): void {
    if (!dialog?.open) return;
    lastResult = skipPack(reveal, cards.map((card) => card.id));

    if (reveal.phase === "revealing") {
      // Before the close starts: a 160 ms close cannot outrun a polite write.
      announcer.say(skipAnnouncement(lastResult.count, cards.length, i18n.locale));
      // Ruling 1b: the landed prefix is collected in one batch; the remainder
      // stays uncollected.
      if (lastResult.skippedMidReveal) collection.markSeenBatch(lastResult.ids);
    }

    document.dispatchEvent(
      new CustomEvent("pack:closed", {
        detail: {
          revealed: lastResult.count,
          skippedMidReveal: lastResult.skippedMidReveal,
        },
      }),
    );
    closingRun = run;
    dialog.close();
  }

  function close(): void {
    closeWithResult();
  }

  function handleBackdrop(event: MouseEvent): void {
    if (event.target !== dialog) return;
    // Until the last settle a stray click must never end the haul.
    if (!settled) return;
    closeWithResult();
  }
</script>

<dialog
  class="pack-dialog"
  bind:this={dialog}
  aria-labelledby="pack-title"
  tabindex="-1"
  onclick={handleBackdrop}
  onkeydown={handleStageKeydown}
>
  <header class="pack-dialog__head">
    <div class="pack-dialog__heading">
      <p class="pack-dialog__eyebrow">{i18n.t("pack.eyebrow")}</p>
      <h2 class="pack-dialog__title" id="pack-title">{i18n.t("pack.dialog.title")}</h2>
    </div>
    <button
      type="button"
      class="pack-dialog__close"
      aria-label={i18n.t("nav.close.pack")}
      onclick={close}
    >
      ✕
    </button>
  </header>

  <div
    class="pack-stage"
    bind:this={stageEl}
    data-phase={reveal.phase}
    data-focus={reveal.focus}
    data-revealed={reveal.revealed}
    data-camera={cameraMode}
    inert={!settled}
    onanimationstart={handleAnimationStart}
    onanimationend={handleAnimationEnd}
    ontransitionend={handleTransitionEnd}
  >
    <span class="pack-stage__pool" aria-hidden="true"></span>
    <p class="pack-stage__count" aria-hidden="true">{counter}</p>
    <div
      class="pack-stage__world"
      bind:this={worldEl}
      style:--cam-tx={`${frame.tx.toFixed(3)}px`}
      style:--cam-ty={`${frame.ty.toFixed(3)}px`}
      style:--cam-scale={frame.scale.toFixed(4)}
    >
      <ol class="pack-stage__list" aria-label={i18n.t("pack.list.aria")}>
        {#each cards as model, index (model.id)}
          <li
            class="pack-stage__cell"
            data-state={cellState(index)}
            data-index={index}
            style={tileDelay(index)}
          >
            <PackCard
              {model}
              {index}
              count={cards.length}
              tabindex={cardTabindex(index)}
              {onactivate}
            />
          </li>
        {/each}
      </ol>
    </div>
  </div>

  <p class="pack-dialog__hint" hidden={!settled}>{i18n.t("pack.hint")}</p>

  <footer class="pack-dialog__actions">
    <button
      type="button"
      class="pack-dialog__action pack-dialog__action--primary"
      disabled={!settled}
      onclick={() => {
        pendingReopen = true;
        closeWithResult();
      }}
    >
      {i18n.t("pack.btn.another")}
    </button>
    <button
      type="button"
      class="pack-dialog__action"
      disabled={!settled}
      onclick={() => {
        closeWithResult();
        oncollection();
      }}
    >
      {i18n.t("nav.catalogue")}
    </button>
  </footer>
</dialog>

<style>
  .pack-dialog {
    display: flex;
    flex-direction: column;
    width: min(100%, var(--elsa-sizes-content));
    max-height: calc(100svh - 36px);
    overflow: hidden;
    padding: var(--elsa-spacing-4);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-colors-bg-raised);
    color: var(--elsa-colors-ink);
  }

  /* `display: flex` above would otherwise keep the closed dialog in flow. */
  .pack-dialog:not([open]) {
    display: none;
  }

  .pack-dialog::backdrop {
    background: var(--elsa-colors-bg);
  }

  .pack-dialog__head {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--elsa-spacing-3);
  }

  .pack-dialog__heading {
    display: grid;
    gap: var(--elsa-spacing-1);
    min-width: 0;
  }

  .pack-dialog__eyebrow {
    overflow: hidden;
    color: var(--elsa-colors-metal);
    font-size: var(--elsa-font-sizes-sm);
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .pack-dialog__title {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-xl);
    font-weight: var(--elsa-font-weights-regular);
  }

  .pack-dialog__close {
    display: grid;
    flex: none;
    place-items: center;
    min-width: var(--elsa-sizes-target);
    min-height: var(--elsa-sizes-target);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-xl);
  }

  .pack-dialog__close:hover {
    background: var(--elsa-colors-surface-light);
  }

  .pack-stage {
    position: relative;
    flex: 0 1 auto;
    overflow: hidden;
    height: clamp(300px, 56svh, 460px);
    min-height: 0;
    max-height: clamp(300px, 56svh, 460px);
    margin-block: var(--elsa-spacing-3);
    contain: layout paint;
    container-type: size;
    min-width: 0;
  }

  .pack-stage__pool {
    position: absolute;
    inset: 0;
    z-index: 0;
    background: var(--elsa-gradients-foil-rise);
    opacity: 0;
    transition: opacity var(--elsa-dur-fade) var(--elsa-ease-out);
    pointer-events: none;
  }

  .pack-stage[data-phase="revealing"] .pack-stage__pool {
    opacity: 1;
    transition: opacity var(--elsa-dur-fade) var(--elsa-ease-out);
  }

  .pack-stage__count {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 1;
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-sm);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
  }

  .pack-stage__world {
    position: relative;
    z-index: 1;
    padding: var(--elsa-spacing-2);
    transform: translate3d(var(--cam-tx, 0), var(--cam-ty, 0), 0)
      scale(var(--cam-scale, 1));
    transform-origin: 0 0;
  }

  .pack-stage[data-camera="focus"] .pack-stage__world {
    transition: transform var(--elsa-dur-focus) var(--elsa-ease-focus);
  }

  .pack-stage[data-camera="pullback"] .pack-stage__world {
    transition: transform var(--elsa-dur-pullback) var(--elsa-ease-pullback);
  }

  .pack-stage[data-phase="revealing"] .pack-stage__world,
  .pack-stage[data-phase="pulling-back"] .pack-stage__world {
    will-change: transform;
  }

  .pack-stage__list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--elsa-spacing-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pack-stage__cell {
    display: block;
    min-width: 0;
  }

  .pack-stage__cell[data-state="hidden"] {
    opacity: 0;
  }

  .pack-stage__cell[data-state="shown"] {
    opacity: 1;
  }

  .pack-stage__cell[data-state="entering"] {
    animation: pack-card-in var(--elsa-dur-cardin) var(--elsa-ease-soft) both;
  }

  @keyframes pack-card-in {
    from {
      opacity: 0;
      transform: translateY(6%) scale(0.96);
    }

    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .pack-stage[data-phase="pulling-back"] .pack-stage__cell {
    animation: pack-tile-settle var(--elsa-dur-tile) var(--elsa-ease-soft)
      var(--tile-delay, 0ms) both;
  }

  @keyframes pack-tile-settle {
    from {
      transform: translateY(var(--elsa-spacing-2));
    }

    to {
      transform: translateY(0);
    }
  }

  @media (min-width: 761px) {
    .pack-stage {
      height: clamp(280px, 46svh, 420px);
      max-height: clamp(280px, 46svh, 420px);
    }

    .pack-stage__list {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  /*
   * A tall phone can fit the 2 × 2 by height: derive the row width from the
   * stage, so both rows land at rest without clipping. The short tier
   * (320 × 480) keeps width-driven cells and scrolls the stage instead.
   */
  @media (max-width: 760px) and (min-height: 700px) {
    .pack-stage__world {
      width: min(
        100%,
        calc(
          (100cqh - 2 * var(--elsa-spacing-2) - var(--elsa-spacing-3)) * 0.7 +
            var(--elsa-spacing-3) + 2 * var(--elsa-spacing-2)
        )
      );
      margin-inline: auto;
    }
  }

  /* Only the stage scrolls, and only in the compressed tier. */
  @media (max-height: 620px) {
    .pack-stage {
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }

  .pack-dialog__hint {
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-md);
  }

  .pack-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--elsa-spacing-2);
    padding-block-start: var(--elsa-spacing-2);
  }

  .pack-dialog__action {
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-2) var(--elsa-spacing-5);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-md);
  }

  .pack-dialog__action--primary {
    border-color: transparent;
    background: var(--elsa-gradients-foil-pearl);
    color: var(--elsa-colors-bg);
    font-weight: var(--elsa-font-weights-semibold);
  }

  .pack-dialog__action:disabled {
    border-color: var(--elsa-colors-line);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .pack-stage__world {
      transform: none;
      transition: none;
    }

    .pack-stage__cell,
    .pack-stage__cell[data-state="entering"] {
      animation: none;
      opacity: 1;
    }

    .pack-stage__pool {
      display: none;
    }
  }
</style>
