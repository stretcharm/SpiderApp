This is a fun design challenge — Spider solitaire’s end state (all 8 runs from King down to Ace built) is visually static, but animations can make victory feel celebratory. Here are several **distinct animation ideas**, each with a simple explanation of the logic required. You could randomly pick one when the player wins.

---

## Implementation status (Quick review)
- **Reviewed**: the design doc is clear and the suggested animations map well to the renderer's capabilities.
- **Implemented**: a set of end-of-game animations have been added to the app and wired to a new preference selector. The existing "return" animation is preserved as one option.
- **Files changed**: See [src/renderer/app.js](src/renderer/app.js), [src/shared/preferences-schema.js](src/shared/preferences-schema.js), and the settings UI at [src/renderer/index.html](src/renderer/index.html).
- **How to choose**: In Settings → Interface you can pick a specific animation or choose *Random* to have the app pick one at win.

If you'd like, I can tweak timings, easing, or add an additional animation from the list — tell me which one to prioritize.

---

## 1. **The Waterfall / Cascade**
**Visual:** All cards travel to the center of the screen, then tumble downward like a waterfall, stacking perfectly into a single neat pile.

**Logic:**
- Identify all 104 cards (or 8 completed runs).
- For each card, compute a target point slightly above the center.
- Animate sequentially (by suit or by run) so they fly in, pause briefly, then fall straight down to a final stack coordinates.
- Use a slight random delay per card so they don’t overlap awkwardly.

---

## 2. **Fanning Out by Suit**
**Visual:** The 8 runs rotate into 4 fans (one per suit) — each fan shows the Ace on bottom, King on top, spread radially.

**Logic:**
- Group cards by suit.
- For each suit, position cards in a semicircle or arc (e.g., angle step 5–8 degrees).
- Animate from their final tableau positions, easing into the fan layout.
- Option: spin the fans slowly after formation.

---

## 3. **Shuffle to Celebrate**
**Visual:** All cards merge into a big pile in the center, visibly shuffle 3–4 times (cards blurring or flipping), then redeal into a giant “YOU WIN!” shape or a big star.

**Logic:**
- Cards move to central pile with a scaling down effect.
- Shuffle: instant random stack reordering, but visually show cards jumping positions quickly (too fast to track, just showing motion).
- Final arrangement: predefine target positions forming text (W, I, N) or a star.

---

## 4. **Royal March**
**Visual:** Kings emerge first from the 8 runs, then Queens follow and line up behind their King, down to Aces — forming 8 neat vertical columns marching off the screen like a parade.

**Logic:**
- Order cards by rank high to low.
- Step 1: all Kings float up and line evenly spaced at top.
- Step 2: next rank moves to position just below its matching King.
- Animate at 0.1 sec per rank step, like a slow wave.
- At the end, all columns march left/off screen, dissolving.

---

## 5. **Explosion into Confetti (with card backs)**
**Visual:** Each card splits into two halves — the face disappears, and the card back turns into a piece of confetti that falls gently. The face values float upward and fade.

**Logic:**
- Hide card front graphic; spawn two particles per card:  
  - One rectangle (colored like card back) tumbles and falls as confetti.  
  - One text sprite (e.g., “A♠”) floats upward with opacity decreasing.
- This doesn’t preserve card order — pure celebratory effect.

---

## 6. **Reverse Build**
**Visual:** Start with the 8 completed runs. One by one, the top card (King) lifts off, then the card below (Queen) lifts — showing the reverse of the winning process, eventually leaving only a single Ace per suit.

**Logic:**
- Pick a random run. From top to bottom, animate each card shifting upward and off to a corner pile.
- After removing King, shift remaining cards up.
- Repeat for another random run until only Aces remain, then Aces spin and wink.

---

## 7. **Card Waterwheel**
**Visual:** Cards arrange in a large circle, with faces outward. The circle spins like a wheel of fortune, then slows down and each card flips face-down together.

**Logic:**
- Calculate circle center, radius based on screen size.
- Assign each card equal angular position (360/104 degrees if all cards, or 360/8 if using run stacks).
- Rotate as a group (transform entire container or individually update angles).
- At end, simultaneously flip all cards to back, then fade out.

---

## 8. **Timeline Run Review**
**Visual:** Fast-forward through the *history* of the game — cards snap quickly showing each move the player made (in reverse or forward), ending on the first deal.

**Logic:**
- Requires storing move history (which many Spider games don’t have by default).  
- If you have move log: visual shows tableau columns rebuilding previous states, card by card, in fast motion.
- If not, skip this — it’s good only for games that recorded moves.

---

## Tips for implementation in a game engine (Unity, Godot, custom)  
- Use a **coroutine** or **animation queue** so multiple cards animate smoothly without overlap errors.  
- Easing functions (`easeOutBack`, `easeInOutCubic`) make card motion feel polished.  
- Random pick at end: store animation functions in an array, pick random index on win, execute.

Would you like me to sketch pseudocode for one of these (e.g., the Waterfall effect)?

Here’s **pseudocode** for **two** of the more popular endgame animations from the list:  

1. **Waterfall / Cascade** (dramatic and satisfying)  
2. **Reverse Build** (more puzzle‑elegant, shows the structure you just built)

The pseudocode assumes you have:
- A `Card` class/object with properties: `suit`, `rank`, `frontImage`, `backImage`, `position`, `targetPosition`
- A `CardAnimation` system that can tween position, rotation, scale, and delay
- A `GameManager` that triggers `PlayRandomEndAnimation()` when the player wins.

---

## Animation 1: Waterfall / Cascade

**What happens:**  
All 104 cards fly to a central point above the screen, then "waterfall" down into a single neat pile.

```
function Animate_Waterfall(cardsList, finalPilePosition):
    // Step 1: Gather all cards from all 8 completed runs into one list
    allCards = []
    for each run in completedRuns:
        for each card in run.cardsInOrder:   // King down to Ace
            allCards.append(card)

    // Step 2: Choose a gather point (center top of screen)
    gatherPoint = (screenWidth/2, screenHeight * 0.3)

    // Step 3: Fly each card to gather point with staggered delay
    for i = 0 to allCards.length - 1:
        card = allCards[i]
        delay = i * 0.02 seconds   // 0.02s between cards = smooth stream
        
        // Fly to gather point
        animate card.position -> gatherPoint
            duration = 0.4 seconds
            easing = easeOutQuad
            delay = delay

        // After reaching gather point, wait 0.1s then drop to final pile
        after animation complete:
            wait 0.1 seconds
            animate card.position -> finalPilePosition
                duration = 0.3 seconds
                easing = easeInBounce   // slight bounce on landing
                rotation = random(-10, 10) degrees   // messy pile look

    // Step 4: After all cards landed, small celebratory bounce on pile
    wait (allCards.length * 0.02) + 0.6 seconds
    for each card in allCards:
        animate card.position.y -> finalPilePosition.y - 8px
            duration = 0.05s
            then return to finalPilePosition.y
            duration = 0.1s
            loop 3 times
```

**Optional upgrade:**  
Make the final pile grow in height slightly so cards don’t all occupy same Z‑space.

---

## Animation 2: Reverse Build

**What happens:**  
It “un‑builds” each run from the top down, one run at a time, until only Aces remain, then Aces spin and wink.

```
function Animate_ReverseBuild(completedRuns):
    // Step 1: Copy the runs so we don't modify actual game data during animation
    workingRuns = deepCopy(completedRuns)   // each run = [K, Q, J, ..., A]
    
    remainingAces = []

    // Step 2: Remove cards from runs randomly until only Aces left
    while workingRuns is not empty:
        pick a random run from workingRuns that has length > 1
        
        topCard = run.pop()   // remove King, then Queen, etc.
        
        // Animate this card lifting up and floating away
        startPos = topCard.currentPosition
        endPos = (screenWidth - 50, 50 + random(0, 200))   // top-right corner pile
        
        animate topCard.position -> endPos
            duration = 0.25 seconds
            easing = easeOutQuad
            scale = 1.0 -> 0.8   // shrink slightly
            rotation = random(-15, 15) degrees
        
        after animation complete:
            topCard.visible = false
            add to a "discard pile" visual count (optional)
        
        wait 0.1 seconds before next removal

    // Step 3: After all runs have only their Ace left
    for each run in workingRuns:
        aceCard = run[0]   // only card left
        remainingAces.append(aceCard)

    // Step 4: Move remaining Aces to center and make them spin
    centerPoint = (screenWidth/2, screenHeight/2)
    radius = 100
    angleStep = 360 / remainingAces.length

    for i = 0 to remainingAces.length - 1:
        ace = remainingAces[i]
        targetAngle = i * angleStep
        targetX = centerPoint.x + radius * cos(targetAngle)
        targetY = centerPoint.y + radius * sin(targetAngle)

        animate ace.position -> (targetX, targetY)
            duration = 0.3 seconds

    // Step 5: All Aces spin simultaneously
    for each ace in remainingAces:
        animate ace.rotation -> 720 degrees  // 2 full spins
            duration = 1.0 second
            easing = easeOutCubic

    // Step 6: All Aces flip to face down together
    wait 0.2 seconds
    for each ace in remainingAces:
        flipCard(ace)   // show card back
        animate ace.scale -> 0   // shrink to nothing
            duration = 0.3 seconds
```

---

## Helper: Random Selector for End Game

```
function PlayRandomEndAnimation():
    animations = [
        Animate_Waterfall,
        Animate_ReverseBuild,
        // Animate_FanOutBySuit,   // you could add others
        // Animate_RoyalMarch,
    ]
    
    randomIndex = randomInteger(0, animations.length - 1)
    chosenAnimation = animations[randomIndex]
    
    // Disable player input during animation
    game.inputEnabled = false
    
    // Run the chosen animation
    chosenAnimation()
    
    // After animation ends (approx 2-4 seconds later)
    waitForAnimationComplete()
    showVictoryText()
    game.inputEnabled = true   // allow new game or menu
```

---
