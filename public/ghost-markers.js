// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Ghost markers: after DORA optimization, show an outlined ghost circle at
// each slider's original position and an arrow pointing to the new value.
// Markers clear when the user touches any slider or reverts/resets.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});

  const GHOST_CLASS = "ghost-marker";
  const ARROW_CLASS = "ghost-arrow";
  const WRAPPER_CLASS = "ghost-track-wrapper";

  /**
   * Build a map of sliderId → originalValue for every slider that changed.
   * @param {Object} before  key→value map of pre-optimization inputs
   * @param {Object} after   key→value map of post-optimization inputs
   * @param {Array<{sliderId: string, key: string}>} trackedSliders
   * @returns {Map<string, number>} sliderId → original numeric value
   */
  function computeChangedSliders(before, after, trackedSliders) {
    const changed = new Map();
    for (const { sliderId, key } of trackedSliders) {
      if (before[key] !== after[key]) {
        changed.set(sliderId, before[key]);
      }
    }
    return changed;
  }

  /**
   * Render ghost markers on the given sliders.
   * @param {Map<string, number>} changedSliders  sliderId → original value
   */
  function showGhostMarkers(changedSliders) {
    clearGhostMarkers();
    for (const [sliderId, originalValue] of changedSliders) {
      const slider = document.getElementById(sliderId);
      if (!slider) continue;
      addGhostToSlider(slider, originalValue);
    }
  }

  /** Remove all ghost markers from the page. */
  function clearGhostMarkers() {
    document
      .querySelectorAll(`.${GHOST_CLASS}, .${ARROW_CLASS}`)
      .forEach((el) => el.remove());
    // Unwrap any track wrappers we added
    document.querySelectorAll(`.${WRAPPER_CLASS}`).forEach((wrapper) => {
      const parent = wrapper.parentNode;
      while (wrapper.firstChild) {
        parent.insertBefore(wrapper.firstChild, wrapper);
      }
      parent.removeChild(wrapper);
    });
  }

  function addGhostToSlider(slider, originalValue) {
    const min = parseFloat(slider.min);
    const max = parseFloat(slider.max);
    const currentValue = parseFloat(slider.value);

    // Clamp original value to slider range for positioning
    const clampedOriginal = Math.max(min, Math.min(max, originalValue));

    // Wrap the slider in a positioned container if not already wrapped
    let wrapper = slider.parentElement;
    if (!wrapper.classList.contains(WRAPPER_CLASS)) {
      wrapper = document.createElement("div");
      wrapper.className = WRAPPER_CLASS;
      slider.parentNode.insertBefore(wrapper, slider);
      wrapper.appendChild(slider);
    }

    // The thumb (18px wide, 9px radius) travels from 9px to width-9px, so its
    // center is inset by the radius at each end of the track.
    const trackWidth = slider.getBoundingClientRect().width;
    const radius = 9;
    const travel = trackWidth - radius * 2;
    const centerX = (value) => radius + ((value - min) / (max - min)) * travel;

    const originalCenter = centerX(clampedOriginal);
    const currentCenter = centerX(currentValue);

    // Ghost circle centered exactly where the original thumb would sit.
    const ghost = document.createElement("div");
    ghost.className = GHOST_CLASS;
    ghost.style.left = `${originalCenter}px`;
    ghost.setAttribute("aria-hidden", "true");
    wrapper.appendChild(ghost);

    // Arrow above the track, between the two circles, with an equal gap from
    // each circle's edge.
    const gap = 4.5; // 0.5 radius breathing room
    const arrowhead = 6; // matches the CSS border width

    const arrow = document.createElement("div");
    arrow.className = ARROW_CLASS;
    const left = Math.min(originalCenter, currentCenter) + radius + gap;
    const right = Math.max(originalCenter, currentCenter) - radius - gap;
    const bodyWidth = right - left - arrowhead;
    arrow.style.left = `${left}px`;
    arrow.style.width = `${Math.max(0, bodyWidth)}px`;
    arrow.setAttribute("aria-hidden", "true");

    // Direction: arrow points from original toward current
    if (currentValue >= originalValue) {
      arrow.classList.add("ghost-arrow-right");
    } else {
      arrow.classList.add("ghost-arrow-left");
    }

    wrapper.appendChild(arrow);
  }

  Object.assign(TC, {
    computeChangedSliders,
    showGhostMarkers,
    clearGhostMarkers,
  });
})();
