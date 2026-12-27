# Robot Town handoff — Phase 22 in progress

Start with [the simulation guide](SIMULATION.md) for controls, economy rules, save behavior, test coverage and Blender export commands. The app runs in a browser with Three.js, Rapier and Web Audio. Generated geometry is tracked. Blender is optional for normal development.

## Resume in a fresh session

1. Start from the latest GitHub `master` of `digitalshare/robot-town`. Check `git status` and create a new topic branch before editing.
2. Run `npm ci`, then `npx playwright install chromium` for browser tests. Run `npm run dev` to play. Use a browser with WebGL 2 and WebAssembly.
3. Run `npm run build`, `npm run verify:missions`, `npm run verify:region`, `npm run verify:population`, `npm run verify:city` and `npm run verify`. The browser smoke test should report the DATA CORE HUB tooltip. See the simulation guide for the other checks. The production build warns about large chunks, including the physics runtime.
4. To exercise regional freight, chart a signal under **Economy → Missions**. After the drone returns, build an outpost under **Economy → Regions**. Send a train, follow it and press Escape. Check the ledger on return and reload to confirm the site persists.

Browser saves stay in local storage. Export a town before switching browser profiles or origins if you want to carry it over. Imported towns require renewed consent for recurring trade. Normal gameplay runs without AI credentials.

## Where to work

- `src/main.js` wires the application together. `src/town/townRobots.js` advances simulation systems.
- `src/town/townStore.js` owns persistence and import handling. Preserve older saves and test reloads during paid trips.
- `src/town/missions.js` handles exploration. `src/town/region.js` handles site levels, stock, freight and automatic dispatch. `src/town/railway.js` builds stations, trains and animated residents.
- `src/ui/region.js` handles player controls. `src/core/fleetCamera.js` handles the train camera. `scripts/verify-region.mjs` covers the trade loop.

## Phase 15 — Living cities

`src/town/population.js` restores regional identities and defines hiring, migration and daily routines. Keep residents separate from recruited town robots. Region ticks and saves run in `region.js`. The railway renders the same records on the platform and in a live cutaway.

Build a workshop at an outpost to see housing demand. Add a dormitory, wait for arrivals and inspect each resident under **View interior**. Close the workshop to release workers and create openings at another site to see them relocate. Check the ledger and reload to verify the moves.

## Phase 16 — Regional economy

The first supply network is in `src/town/supply.js`. Each route stores its own inventory, batch progress, dispatch setting and pending shipment. The Regions dashboard shows the three mills and their links. Local transfers use the saved shipment timer to position animated drones in `src/town/freight.js`. The market uses town credits only on explicit orders. Residents consume service kits every minute. Paid trains to town keep their original costs, trips and camera.

Run `npm run verify:supply` and `npm run verify:city`. To try the production loop, develop all three outposts and enable all three links under **Supply network**. Look for the community hall after six batches.

Select **Follow cargo drone** during a transfer. Check that buying inputs preserves reserved arrival slots. The regional market and follow controls are created in `src/ui/region.js` before fleet camera binding.

## Phase 17 — Autonomous construction and city planning

Each developed site has separate permissions for local housing and employment, stage upgrades and a single infrastructure project. See `src/town/planning.js` for priorities, reserves and the project timer. `src/town/region.js` runs plans in map order and uses the existing manual build transaction. Import clears spending permission in `src/town/townStore.js`.

Run `npm run verify:planning`, `npm run verify:construction` and `npm run verify:city`. To try it, build a fresh outpost and enable automatic construction under **Economy → Regions**. With enough resources the planner builds a workshop, then a dormitory. Check the ledger and resident arrivals.

Open **Regional infrastructure** to approve a warehouse or rail substation. Use **View site** to see active hoists and scaffolding. The exterior lots and animation live in `src/town/construction.js`. Stage upgrades require their own opt-in and completed trips. Verify that a mid-project reload resumes the timers, while an import clears permissions and retains completed assets.

## Phase 18 — Community life

Regional residents meet in the commons. Under **Economy → Regions → View interior**, select **Pair chats** and watch the resident list after two gatherings. Check each housemate and reload to verify the connection.

The settlement clock in `src/town/region.js` orders migration and meetings. `src/town/community.js` stores each bond once with the lower ID's current settlement. Moves transfer those records and dissolve local households. Keep the crew partnership system separate. Run `npm run verify:community` and `npm run verify:community-view`.

Select **Host festival next gathering** after two ordinary meetings or wait for the community hall to host after three. Run `npm run verify:community-view -- --festival` for the festival screenshot and UI checks. Traits are derived from permanent IDs in `community.js`. `population.js` ranks movers by need and friendship. `supply.js` allocates shared kits to households first.

## Phase 19 — Regional governments, diplomacy and cooperation

The first release on `phase-19-diplomacy` adds elected delegates and opt-in mutual aid. Open **Economy → Regions → Regional assembly** with two developed sites. Propose aid with spare kits, wait 15 seconds and check the directional counts when a partner runs short.

`src/town/diplomacy.js` handles elections, agreements and reserves. Each pair has one record on the lower indexed route. In `supply.js`, process all simultaneous local claims before requesting aid. `population.js` replaces delegates who move away. `townStore.js` clears permissions on import. The panel lives in `src/ui/assembly.js`.

Run `npm run verify:diplomacy` and `npm run verify:assembly-view`. The latter saves `shots/assembly.png` and `shots/assembly-request.png`.

Delegates now request aid after missed service. Review proposals after all transfers settle. Trust derives from delivered kits and affects partner selection. The requesting route can be index zero, so check explicitly for null. Only player approval starts talks. Dismissal or withdrawal suppresses automatic proposals for a term.

Barter agreements and joint depots live under **Economy → Regions → Supply network**. Each sending mill owns the record for its directed link. `src/town/supply.js` checks the buyer's kit reserve and settles payment at departure. `src/town/region.js` deducts both depot contributions together. Preserve the duration recorded at launch when drawing drones, including flights that span a depot opening. Imported towns retain funded construction and disable future barter.

Run `npm run verify:supply` for reserve, timing, import and flight checks. Run `npm run verify:barter-view` for the controls and `shots/barter.png`.

The regional council in `src/town/regionalCouncil.js` is separate from the town council. Its single saved clock and latest ballots live on route zero, even when that site is undeveloped. `advanceSupply` splits ticks at session boundaries and runs voting after local service and aid. `approveResolution` in `region.js` checks the session and current eligibility before calling the existing build, public works or negotiation transaction. Votes never authorize spending on their own.

Run `npm run verify:regional-council` and `npm run verify:assembly-view`. The browser scenario captures `shots/regional-council.png` and approves a unanimous relief proposal.

Reputation is derived in `src/town/diplomacy.js` from donated kits, outgoing barter, completed outbound depots and setbacks on each bilateral pact. Trust remains specific to a pair. Two failed negotiations or dismissed requests block aid until the player starts mediation in **Regional assembly**. The supply clock handles the 30-second timer. Reconciliation never authorizes transfers.

Run `npm run verify:diplomacy` for reputation, disputes, ranking, import and mediation. The assembly browser test also captures `shots/dispute.png` and starts mediation.

## Phase 20 — Regional events, disasters and emergency response

Phase 19 merged at `1ba5143`. On `phase-20-emergencies`, build a regional outpost and select **Economy → Regions → Enable emergencies**. Check the first warning, send two spare kits or let the storm ground departures, then watch the next site's mill during a tremor.

`src/town/emergencies.js` stores a shared schedule on route zero. `advanceSupply` splits ticks at phase boundaries. Keep paid trains, airborne cargo and local service running. `dispatchResponse` checks the incident number, live treaty and surplus before saving the debit and recovery together. Imports disable future incidents. The alert and controls live in `src/ui/economy.js` and `src/ui/emergencies.js`.

Run `npm run verify:emergencies`, `npm run verify:emergencies-view` and `npm run verify:supply`. The browser check captures `shots/emergency.png`.

`src/town/emergencyScene.js` creates a shared exterior effect group on the first visible incident or deployment. The railway updates it from simulation time. `emergency.team` tracks seconds left in the 16-second response animation independently of the hazard schedule. Keep kit debits and service recovery in the dispatch transaction. Viewing the incident or the team selects the affected settlement and exits any interior.

Use `npm run verify:emergencies-view -- --storm` and `npm run verify:emergencies-view -- --quake` to capture `shots/storm.png` and `shots/quake.png`. The default scenario also captures `shots/response-team.png`.

Response stations and backup systems are available under **Economy → Regions → Emergency preparedness**. Each route stores `preparedness.level` and `preparedness.policy`. Purchases use the planner reserve check and appear on the south platform in `construction.js`. Loading older towns defaults to manual dispatch. Imports retain upgrades and clear automatic permissions.

At the warning boundary, `advanceEmergency` checks local and partner surplus after service and routine aid. Both sites must opt into shared dispatch. Automatic and manual responses use the same transaction. Run `npm run verify:emergencies` and `npm run verify:preparedness-view` for policy, funding, save and browser checks. The latter captures `shots/preparedness.png`.

Cascades follow the directed mill links in `src/town/mills.js`. `recover` records the outcome before issuing a secondary warning. A secondary incident cannot propagate. A sheltered settlement keeps residents in place and pauses milling and the resident clock while supply service continues. Split long ticks at the warning and impact boundaries so returning residents resume at the correct time.

**Economy → Regions → Disaster history** summarizes the 12 latest resolved incidents. Run `npm run verify:emergencies` and `npm run verify:cascade-view` to check cascade limits, evacuation, history retention and `shots/disaster-history.png`.

## Phase 21 — Regional transportation, passenger networks and intercity travel

The first milestone adds one shared, manually booked passenger shuttle. Open **Economy → Regions → Passenger network** with two developed settlements. The shuttle travels independently of freight and supply trains.

The home settlement stores `journey` and a cumulative `visits` count. Restore journeys after population IDs are normalized. In `src/town/region.js`, split ticks at arrival and homecoming so `src/town/passengers.js` can check the destination and award a bond once. The passenger retains a home and job. Exclude them from migration, local gatherings, shelter counts and home rendering until return.

`src/ui/passengers.js` handles booking and the itinerary. `src/town/passengerShuttle.js` derives the flight and turn from elapsed simulation time. The fleet camera follows the shuttle until exit or homecoming.

Run `npm run verify:passengers` for simulation and save checks and `npm run verify:passengers-view` for the Chromium flow. The latter captures `shots/passengers.png` and `shots/passenger-flight.png`.

### Scheduled passenger service

The shared shuttle now has three seats for automatic trips. The player can schedule all three settlement pairs. Each departure reverses the next origin and destination, even when skipped. The network timetable lives in `routes[0].service`. Each pair’s 12 slots cover both directions over six rounds so the two- and three-round friendship intervals repeat consistently. `passengerDemand` ranks residents at dispatch. The UI previews the current demand.

Restore legacy `journey.id` as a one-element `journey.ids` list. Count arrivals per rider and charge power once per departure. Advance the timetable before persisting a landing. Imports clear the schedule and retain the paid passenger list. The browser check also captures `shots/passenger-service.png`.

### Passenger terminals and route rotation

Under fixed rotation the first pair in `routes[0].service` owns the next departure. Its `queue` contains the other pairs in order. Old single routes restore with an empty queue. Each departure moves the reversed pair to the back. Adding or removing a pair preserves the shared countdown. The simulation rechecks eligibility before charging the fare.

`passengerTerminal.js` supplies the batched concourse geometry and queue positions. `railway.js` moves local resident meshes into the waiting area for the final eight seconds. At dispatch the shuttle takes over those positions. Its boarding and arrival animations derive from elapsed time so they resume after reload. A closed destination keeps riders in the cabin. Run both passenger checks for route rotation, gate alignment, emergency holds, camera controls and save compatibility.

### Intercity commuting

A scheduled pair may opt into commuter priority in both directions. `src/town/commuting.js` matches local job seekers to positions beyond the destination’s bed capacity. A successful arrival starts a 120-second assignment. The home settlement owns `commuters`. Rebuild `incoming` from validated assignments so the same worker never fills two jobs. The regional tick splits at expiry, before processing any renewal arriving at the same instant.

Older schedules default to social trips. An in-flight `journey.workers` list is restricted to the paid manifest. Imports preserve paid trips and active assignments while clearing future dispatch permissions. Run `npm run verify:commuting` and `npm run verify:passengers-view`. The latter captures `shots/commuting.png`.

### Fleet upgrades and transport dashboard

Open **Economy → Regions → Passenger network → Transport dashboard**. `src/town/transport.js` defines upgrade costs, seat limits, slot spacing and gate reservations. The first route stores fleet size. Each developed site stores its terminal expansion and directional traffic totals. Rebuild the fleet from paid journeys and validate craft IDs during restore. The dashboard sums both directions and previews demand for each scheduled pair’s next direction.

Each home can have one paid journey. Each destination reserves one arrival pad per active trip. Resolve returning travelers before selecting hosts for simultaneous arrivals. The camera follows the selected craft. The second shuttle adds a separate arrivals concourse at every developed site, so buy it between flights.

Run `npm run verify:shuttle-fleet` for purchases, capacity, simultaneous flights, gate conflicts and reloads. `npm run verify:passengers-view` covers the dashboard and camera selection and captures `shots/transport.png`.

### Dispatch policies and commuter reliability

`src/town/dispatch.js` provides the same read-only departure forecast to the timetable, the 3D queue and the regional tick. Reevaluate candidates at dispatch. Adaptive policies can substitute a ready scheduled pair without adding a slot. Persist each pair’s wait counter and advance idle directions to avoid freezing social demand. The dashboard reports successful route substitutions and resolved work trips.

Count missed work requests at a skipped departure or when a rider loses a match at arrival. Only a started or renewed assignment counts as fulfilled. Older saves and imports select fixed rotation. Imports also clear scheduled spending. Run `npm run verify:dispatch` for selection, fairness, congestion, statistics and save behavior.

## Phase 22 — Regional commerce and industrial automation

The first milestone adds automated packing factories and three-shipment contracts under **Economy → Regions → Factories and contracts**. Each contract uses the existing mill link and cargo drone. `src/town/industry.js` owns factory state. Restore it after supply so the saved transit timer can validate the airborne price. `contractPrice` in `supply.js` derives the bid from the current market and downstream shortages. Validate it again when signing.

Deduct two exports when packing starts. At launch, transfer the locked price to `factory.cargo`, decrement unshipped orders and reserve two downstream slots. The supply loop clears the airborne price and credits the town through `receiveOrder` at delivery. Local reloads preserve active contracts. Imports cancel future orders and keep the factory, committed work, cargo and earnings. The animated crate in `construction.js` follows the same packing timer.

Run `npm run verify:industry` for pricing, production, payments, emergencies and reloads. Run `npm run verify:industry-view` for the Chromium controls and `shots/industry.png`.

### Factory employment, storage and profitability

Factory tiers 0–2 add the same number of operator jobs. `factoryStaff` in `population.js` allocates local and incoming workers. Keep factory operators out of the freight multiplier. `factory.processing` stores remaining work at the base rate. The supply loop applies current packing speed and the regional clock splits at recruitment and commuter boundaries.

Restore racks before validating supply inventories, then restore machine tiers before commuter assignments. `factoryAccounts` derives lifetime credit investment from installed equipment and keeps pending revenue separate. A pre-upgrade factory defaults to tier zero. The industry checks cover mid-order upgrades, worker arrivals and expiry, warehouse imports, net credits, and the dashboard in Chromium.

### Automatic contracts

A factory's `floor` is zero for manual operation or an integer from 9 through 19 credits. The supply loop checks live bids before dispatch at each simulation step. Only idle lines with no contract cargo can sign. Changing the floor leaves current prices untouched. Auto-send and barter exclude automation. Local saves retain it, while cancellation and import clear it through `cancelOrder`.

`packingForecast` in `supply.js` overlaps mill batches with packing and counts a committed package once. It uses on-site stock only. Run both industry checks for threshold changes, final delivery, cancellation, import and shortage coverage.
