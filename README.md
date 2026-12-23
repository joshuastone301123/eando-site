# Equal & Opposite site, draft v0.6 (owner-only, not published)

Open index.html in a browser (or serve the folder). Vanilla HTML, CSS and JS with canvas 2D. No libraries, no network calls.

## Flow (12 stops, one ball)
0. Gate: every ball drifts on its own by a few pixels (3 to 5 px, never a clack), so the cradle reads as alive but at rest. The headline sits a little lower and the cradle is shorter, on a lower floor. Drag any ball, any number of fingers, and let go. Exactly three grouped clacks, then the end ball jumps off. Its string springs back as a loose rope with a small ring. The ball hops off the base, bounces on the table, rolls a little way up the first hill, rolls back and settles at the first stop. The headline finishes its word reveal before the ball comes to rest.
1. Stops 0 to 6 on one track: headline, Touring, Releasing music, Production needs, Selling merch, A brand deal, Two ways in. Between stops the track has hills and dips. The horizon sits lower (72% down on phones, 74% on desktop) and the headlines sit lower. In the opening line, "equal and opposite" is the green phrase. At each stop the ball rocks a few pixels until the next push.
2. Launch (6 to 7): the ball runs off the last stop down the S-curve, flies, and the camera travels to reveal the scale. It lands on the inner side of the left plate, bites (backspin), hops back toward the middle and settles.
3. Scale tiers (7 to 10): one swipe or scroll gesture is one step, and it starts the moment the gesture does. Each step grows the green weight (1, 1.45, 2, 2.7 times), tips the beam further (0, 5, 10, 15 degrees) with a small settle and a faint ring, and brings in the new "Your move" and "Our move" lines with the same word reveal as the track. The pole is shorter and the pans hang lower. The beam and pans sway slowly at rest.
4. Dump (10 to 11): on phones the base spans the full screen width and the throw carries the ball past its left end. The weight outgrows the scale and the beam slams into its stop. The slam pops the ball about two ball heights off the plate, and it arcs clear of the rim in one go (it never rolls off), passing behind the pan's near string. Its sideways speed bleeds off as it falls, so it drops near-vertically into the final cradle, lands inside the frame beside the empty slot, bounces once and rises into the empty string, which swings out along its arc to meet it.
5. Final cradle: shown on its own. Every ball can be dragged, several at once, while it swings. Balls bounce cleanly off each other (no sticking). The clack counter rolls like an odometer.

## How the ball is controlled (stops 0 to 6)
The ball is a real ball on the track.
- Scroll gives it a push per notch, softly capped so it never runs away. A swipe or drag tracks the finger's speed, and a quick flick hands its speed to the ball on release.
- Gravity acts on hills and dips. A dip never holds the ball: it runs through. On a hill it slows, can nearly stop at the top, and when it crests fast it can leave the ground and bounce on the way down.
- Let go and the ball keeps its momentum. The backstop: once a free ball is within about a third of a stop and heading for it, it brakes smoothly to rest exactly on that stop and never glides past. A ball left short drifts in. There is no spring snap.
- The camera frames the stop the ball is going to rest at, worked out with a short forward simulation. The words hold still while the ball plays around them.
- Each green "Financial reaction" line is one line, the same size at every stop, sized to fit the phone width. It sits just above the track and the resting ball and never crosses the horizon; the ball passes under it and brushes the words as it crests a hill. The words stay up until the ball has rolled out from under them.
- A finger held on the ball holds it against a slope.
- Going back from the scale or the final cradle is a quick fade, not the physics played in reverse.
- Arrow keys, space, the step dots, Home and End still move exactly one stop or jump.

## Rules honoured
- Ball radius is the same in every scene.
- No green on any ball. Green is only on type, the weight block, its ring and the base light strip.
- Free balls in either cradle can never swing above the bar (energy cap, damped release).
- Public copy has no client names and no em dashes.
- [NEEDS DATA]: contact email and booking link (placeholder on the last screen).

## Assumptions
- "When the ball gets too big" is built as: the ball stays one size, the weight on the other pan grows until the scale tips and the ball falls off.
- Two station lines are my wording: Selling merch (Sales tax and inventory) and A brand deal (Invoicing and late payments).
- Pulling from the right gives four clacks before the jump (cradle parity); from the left it is exactly three. Kept so any ball can still be dragged.
- Josh's screenshot note "shorten" with the pole was read as: a shorter pole and pans that hang lower.
- The final cradle frame is a little wider than the opening one, so the falling ball has room to land inside it.
- Copy is unchanged for now, per Josh ("let's just get the look down first").

## Debug
Add ?debug to the URL for window.__dbg (go, tick, wheel, touch, grab, key, state, tables). Add ?manual to step frames by hand and ?dpr=2 to force retina rendering. Review films: /workspace/drafts/review/film.js.

## Pass 4 (2026-12-23)
- Roll into rock is one continuous motion: at each stop a single oscillator inherits the ball's position and speed and swells to the small steady rock (no timer, no jump).
- "Two ways in" is now "Three ways in": Hourly consulting, System building, Business management.
- "Got a move in mind?" is one line on every screen size (shrinks to fit). The opening "Let go to enter." lines never wrap.
- Stop text is smaller: white actions about 4.8vw (was 6.6vw), green reactions about 4.2vw, both one line.

### Assumptions (pass 4)
- Card descriptions and the tags By the hour, Project, Ongoing are drafted from the earlier service ladder notes. No prices shown. [NEEDS DATA: confirm wording and whether Business management is a monthly retainer.]

## Pass 5 (2026-12-23)
- Each step now eases in: the final approach follows a speed that falls with the distance left (smooth curve, no constant-brake stop). Keyboard and button steps already used a smooth spring.
- The rock begins where the ease ends: the ball is handed to the oscillator while still moving, so it glides through the stop and swings out about 7px (4px on phones), then the swing decays slowly (about 3 s per halving) to a faint idle of about 1px until the next push.
- Pass 6: more momentum into each stop. The final approach slows to a gentle glide speed instead of near zero, and the rock takes over while the ball is still moving, so the first swing runs about 12px past the stop on desktop (7px on phones), then comes back and settles as before.
- Pass 7: one continuous deceleration into the rock. The ease now starts 0.42 of a stop away (was 0.32) at a gentler rate, tapers to zero acceleration exactly at the stop, and the rock takes over as the ball crosses the stop (not before it). Key steps use the same law. Frame-to-frame change in acceleration at the handoff is now 10 to 25 px/s^2 (was up to 390).
- Pass 8: more room between stops. Stop spacing is 0.92 of the screen width on desktop (was 0.62) and 1.1 on phones (was 0.8). Swipe flicks get a 1.3x boost so a short flick still reaches the next stop. Easing zone, rock and hills scale with the spacing.
- Pass 9: the track end trails off. Past the last hill the ground thins to a fine edge and fades to nothing toward the right, with the rim line fading too (no vertical cliff). The scale now stands on a ground line that fades out to both sides, so the base is no longer floating.
- Pass 10: the ramp now ends in a real cliff: a tight rounded lip, then a near-vertical face with two small ledges that drops out of the bottom of the frame (no fade). The scale sits much farther from the lip (flight distance 0.95 of screen width on desktop, 0.72 of height on phones) so the face has room. Dips and bumps between stops are about 1.45x taller. The scale stands on a defined platform (cradle-style base with a green inlay and clean ends), and the dump throw is lengthened until the ball clears the platform's left end before it drops to the final cradle.
- Pass 11: a longer, gentler ramp up (ramp length 0.85 of screen width, softer curve) into a wider rounded crest before the cliff face drops away.
- Pass 12: steeper, more curved ramp up to the cliff. The trough is deeper (62% of screen height, was 50%) and the lip sits at most 65% of that depth (was 85%), so the climb is about 3x taller (desktop 720 high: 54px to 156px). The curve toward the crest is stronger (exponent 1.7, was 1.5). Cliff face unchanged.
