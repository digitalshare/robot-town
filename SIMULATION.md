# Robot Town simulation

Run `npm ci` and `npm run dev` from the repository root. The browser needs WebGL 2 and WebAssembly. A full town day takes 12 minutes at normal frame rates. Pausing the clock holds the lighting and shift schedule while robots continue to move.

## Listen to the town

Open the clock in the lower left and choose **Enable sound**, or press **M** to toggle audio. Each page load starts silent. **Volume controls** remembers Master, Town, Weather and Music levels in this browser. These settings stay separate from town exports. Hiding the tab suspends playback.

- **Town** follows the camera. Zoom in over a route for footfalls and treads, or follow a vehicle to hear its motor change with speed. Nearby machinery pulses during production. Faults, repairs and deliveries have distinct cues. The mix prioritizes the two nearest simultaneous robot contacts and three closest road vehicles.
- **Weather** layers gusts and rainfall. Enter a building to hear rain on the roof and leave outdoor traffic behind.
- **Music** combines sustained chords and short melodic notes. Night lowers the register and slows the pulse. Rain softens the melody.

The browser synthesizes these sounds with Web Audio. They need no downloaded samples, microphone access or AI credentials. For a quick stereo check, select **Rain**, enable sound and choose **Play cinematic tour**. Press **M** during the tour to mute or resume.

## Explore the west range

Open **Economy → Missions** and choose **Chart sector** beside one of the three signals. The expedition drone has its own landing pad west of town. It can fly while the cargo drone continues deliveries. Select a signal or site name to center the map. **Follow drone** switches to the chase camera. Press Escape to return to the map.

Each 25-second flight spends power at launch, works at the site for five seconds and pays out on return. Check the ledger for rewards. Mapping costs 6 power and earns 12 credits. A distress signal unlocks a rescue costing 12 power. The drone brings back one robot and earns 30 credits. Select **Welcome to housing** to add that robot to the roster. If housing is full, the recruit waits until a place opens.

| Site | Stranded robot | Supplies per collection |
| --- | --- | --- |
| Copper Ridge | Sentinel | 8 alloy |
| Relay Basin | None | 2 alloy and 3 goods |
| Glass Flats | Service unit | 5 alloy and 1 good |

After mapping and any required rescue, each collection costs 9 power. The site replenishes over 120 seconds of active play. **Auto dispatch** starts off. When enabled it chooses affordable rescues, then unexplored signals, then supplies, leaving at least 40 power after launch. Turning it off lets the current flight finish. Flights and replenishment pause while away. Saves retain discoveries, progress, cooldowns and recruitment. Imports resume active flights with automatic dispatch disabled.

## Develop the west range

Once a charting flight returns, open **Economy → Regions**, choose the site and select **Build outpost**. Each site has its own railway, stock and upgrade history. Use **View site** to see the district on the map or **Follow train** for a moving view. Escape leaves the train camera. **Town center** returns the map to town. Local robots animate the district and stay separate from the town workforce.

| Stage | Completed trips required | Construction cost | Stock capacity | Base time per lot |
| --- | ---: | --- | ---: | ---: |
| Outpost | 0 | 45 credits and 4 alloy | 1 | 75 s |
| Settlement | 1 | 65 credits, 6 alloy and 1 good | 2 | 55 s |
| Trade hub | 3 | 90 credits, 8 alloy and 2 goods | 3 | 35 s |

Each stage adds one lot. **Send train** spends one local lot, 4 power (3 with a rail substation) and the outbound cargo immediately. The train brings the return cargo to town after a 20-second round trip. The ledger records both transactions.

| Site | Send | Receive |
| --- | --- | --- |
| Copper Ridge | 1 good | 6 alloy |
| Relay Basin | 4 alloy | 2 goods |
| Glass Flats | 1 good | 32 credits |

**Enable recurring trade** allows that route to dispatch when stock and cargo are available and at least 40 power will remain. Stopping recurring trade lets the current trip finish. Trains and production pause while away. Reloading resumes progress and route settings. Importing a save resumes paid trips with recurring trade disabled.

## Living cities

In **Economy → Regions**, develop a mapped site to welcome the first operator. Each site tracks its own beds, filled jobs and housing shortage. Outposts, settlements and trade hubs provide 1, 3 and 5 beds respectively and 1, 2 and 3 base jobs. Completing the second freight round trip adds one permanent job. Each filled non-factory job after the first increases freight production speed by 10%. Factory operators speed up packing. Freight costs and returns stay the same.

- **Dormitory** adds two beds for 30 credits and 3 alloy. **Workshop** adds two jobs for 40 credits, 4 alloy and 1 good. Each can be built once per site. Closing a workshop suspends its jobs. Reopening is free.
- Every 30 active seconds a site with both a spare bed and an open job welcomes one robot. Job seekers elsewhere in the region move first. If no regional worker wants to move, a new resident arrives from the frontier. Check the ledger for arrivals. A resident without work keeps their berth until another site has room.
- **View interior** opens a live 3D cutaway. Select a WR number to inspect the robot's origin, berth, occupation and activity. Residents take staggered 60-second shifts, moving between charging bays, work consoles and the commons. Use **Leave interior** to restore the buildings or **Town center** to return home.
- Regional residents never consume town housing, join the crew or vote in council elections. Legacy districts start with one resident per original bed. Identities, workshop status and shift progress survive reloads and transfers. Population changes pause while away.

## Regional assembly

Open **Economy → Regions → Regional assembly** to see each settlement's delegate, election result and available service kits. Every 180 seconds of simulation time, residents vote for their closest local friend or themselves if they have no local friend. The lowest resident ID breaks a tie. A settlement holds an immediate election if its delegate moves away.

### Regional council

With two or more developed sites, delegates vote every 60 seconds of active play. Each casts one vote for a specific project or relief request. The panel shows the last ballots and time to the next vote. A proposal needs more than half the votes. A split vote leaves the decision open until the next session.

Delegates prioritize pending relief requests, then weigh housing and job shortages against warehouse loads and rail traffic. They favor local projects. Hosts favor dormitories, Loyal delegates favor warehouses and Adventurous delegates favor substations. If there is no eligible proposal, delegates abstain.

A vote alone grants no permissions. **Build now** pays for the indicated dormitory or workshop immediately while protecting construction reserves. **Approve once** uses the regular infrastructure timer and charges at completion. **Approve relief talks** starts negotiations for the named pair. Approval is available once per session while the proposal remains eligible. You can still manage projects and aid directly. Reloading restores the latest ballots and countdown.

### Mutual aid

Develop two sites and select **Propose mutual aid**. After 15 seconds, delegates agree if either settlement has spare kits, the two share a friendship or they have exchanged aid before. You can cancel talks, retry a declined proposal or end an agreement at any time.

If residents miss service after existing aid, their delegate can request help from one settlement with spare kits. Each kit delivered in either direction earns one trust point up to three. Delegates choose by trust first, regional reputation second and spare kits third. A pending count appears on **Regional assembly**. Select **Approve talks** to start the usual negotiation. A request alone never authorizes transfers.

Requests clear at a service check if the shortage ends or the proposed partner runs out of surplus. **Dismiss**, **Cancel talks** and **End agreement** pause new requests between those two sites for 180 seconds. You can still propose aid manually during that time unless a dispute is open.

When service is due, all sites serve their own residents first, starting with households. A partner can cover one missing kit per service cycle, rising to two after three kits have crossed between the pair in either direction combined. Donors reserve enough kits for their next service. Loyal delegates reserve one extra. Aid uses local stock only and leaves credits and freight untouched.

Older saves elect delegates automatically and start without agreements. Reloading restores pending requests, cooldowns, elections, talks and active agreements. Importing a town keeps election results and transfer counts but clears pending requests, cancels talks and ends agreements.

### Reputation and reconciliation

The Regional assembly shows each settlement’s reputation out of 100. Every settlement starts at 50 and earns five points per donated service kit, two per outgoing barter exchange and ten for opening its outbound joint depot. Older saves receive credit for recorded contributions. The score is capped at 100 before penalties.

A negotiation that ends in a refusal or a request you dismiss adds one setback to the pair. Each setback costs both settlements ten reputation points. Canceling talks or ending an agreement carries no penalty. After one setback, the pair is **Strained**. A successful aid delivery clears that setback.

Two setbacks open a **Dispute**. The pair cannot request or negotiate new aid. Other partnerships, barter and construction continue. Choose **Start mediation** on the pair’s card. After 30 seconds of active play, both settlements recover the lost points and can request aid again. Mediation clears the pair’s cooldown and preserves its trust history. It costs nothing and grants no aid permission. Disputes and mediation progress survive reloads and town imports.

## Community life

Open **Economy → Regions → View interior** at a developed site and select a resident. The Community panel shows their housemate, contacts and connection points. Friends living elsewhere have their current settlement listed beside their names.

With at least two residents, the settlement gathers once per 60 active seconds. Robots walk to the commons and return to their routines afterward. At second 46 of the local cycle, the current format determines how points are awarded.

- **Open house** gives every pair one point. Use this to introduce new arrivals.
- **Pair chats** gives matched pairs two points. Existing households pair first, followed by the strongest ties. An odd guest joins one conversation for a point with one participant.

Residents become friends at two points. At four points, two local residents without housemates form a household. Each household adds three satisfaction points up to a town score of 100. Housemates share one service kit per minute. Each robot keeps its own berth and job eligibility. A move ends the local household and preserves friendships. Scores stop at 99.

### Lantern festivals

After two ordinary gatherings, select **Host festival next gathering** in the Community panel. You can cancel before scoring. A settlement with a community hall automatically holds a festival after three ordinary gatherings. A festival replaces one gathering, then the selected format resumes. Everyone gains two points with each neighbor, plus one if either participant is a Host. The next festival unlocks after two more ordinary gatherings.

Gatherings are free and pause offline. Saves and imports retain festival bookings, gathering format, relationships, households and the shift clock. Saves from before community life begin with open houses and no connections.

### Social traits and moves

Each resident has a stable trait determined by their WR number. The Community panel shows the selected robot's trait and current ties.

| Trait | Social effect | Points needed to move for a friend |
| --- | --- | ---: |
| Adventurous | Will move as soon as a friendship forms | 2 |
| Host | Adds one point per festival connection, once per pair | 4 |
| Loyal | Adds one point per pair chat with an existing housemate, once per pair | 6 |

Job seekers take priority over moves caused by shortages, then residents may move to join friends. Within each group, stronger destination ties have priority. A voluntary move requires a connection stronger than the robot's closest local tie, an open bed and job, and a supplied destination with no missed service and at least the same satisfaction score. It never breaks up a household or takes the operator. The ledger names the friend the robot joined.

## City planning

Open **Economy → Regions** and select a developed site. The **City planner** explains which expansion would help and shows the cost. Automatic construction starts off. Enabling it authorizes just that site to build its dormitory and workshop once each, for at most 70 credits, 7 alloy and 1 good in total. Stage upgrades and infrastructure have separate permissions.

- When jobs outnumber beds, the planner prioritizes housing. With openings and spare beds, it waits for arrivals. When jobs are full or residents need work, it proposes a workshop. Closing a workshop suspends planning.
- Each project needs 20 active seconds. The planner pauses whenever the build would leave town with less than 40 credits, 4 alloy or 1 good. Materials are charged only at completion. Simultaneous plans check the shared balance in map order.
- **Stop automatic construction** cancels progress without charge. Building manually still works. Changing the recommended project resets its timer. After both expansions, planning ends automatically.
- Local reloads resume approved plans. Construction pauses offline. Imported towns keep completed projects and clear automatic construction permission and progress.

### Stage upgrades and public works

Use **Auto-upgrade through trade hub** on a developed site to allow both remaining stages. Each stage needs the freight trips and materials in the development table. The 20-second timer starts after the qualifying train returns. This permission never dispatches trains. You can still upgrade manually. Doing so resets the stage timer. **Stop stage upgrades** cancels pending upgrades, and reaching trade hub switches them off.

Open **Regional infrastructure** for a ranked list of projects. Busy rail lines and nearly full warehouses rank higher. Choose **Approve once** to authorize a specific project at a specific site. Changes in the ranking leave that choice intact. Each site can have one public work in progress. Choose **Cancel project** to withdraw it before completion.

| Project | Cost | Effect |
| --- | --- | --- |
| Rail substation | 35 credits and 4 alloy | Saves 1 power on each future train, including recurring trade |
| Warehouse | 45 credits, 5 alloy and 1 good | Increases both input and export capacity from 6 to 10 |

Use **View site** to watch scaffolds, moving hoists and rising walls on the exterior platform. Local expansions, public works and stage upgrades can progress together. Each takes 20 active seconds and uses the same town reserves. At a single site, local expansions check funds first, followed by public works and stage upgrades. Completed projects survive imports. All three permissions start off in older saves and are cleared on import.

## Intercity passenger travel

Develop two settlements and open **Economy → Regions → Passenger network**. Choose the departure site, destination and resident. Manual bookings send one resident on the shared shuttle. Booking costs 3 power and requires at least 40 power to remain. Select **Follow passenger shuttle** to watch the trip. Press Escape to leave the camera without interrupting travel.

Choose **Schedule selected route** to let residents travel automatically. Repeat for each pair of developed settlements, up to three routes. The starting fleet offers one departure every 60 simulation seconds. With fixed rotation, routes take turns and each reverses direction after its slot, even if skipped. With all three routes active and one shuttle, each pair gets a slot every 180 seconds. Each scheduled round trip initially carries up to three residents for 3 power total. The timetable shows current interest. The shuttle skips a departure at no cost if nobody wants to go, no shuttle or gate is available, either site is closed or the reserve would be breached.

Residents with the weakest ties to the destination delegate get seats first. Residents seek introductions and friendships on every departure from home. Friends request a visit every second opportunity, then every third once they have five bond points. At 99 points they stop requesting visits. Each rider who meets the delegate counts as one completed visit.

Choose either direction of a scheduled pair and press **Stop selected route** to remove it. Paid trips continue. Local saves retain the queue and countdown. Imported towns need a new opt-in for scheduled spending.

Each developed settlement has a raised passenger terminal above the freight line. During the last eight seconds before an available departure, prospective riders gather at the marked waiting area. Demand and funds are checked again at departure.

The trip takes 32 simulation seconds, including two seconds to board, ten seconds in flight each way, eight seconds at the destination and two seconds to disembark at home. Meeting the local delegate adds one bond point on arrival. Two points make a friendship. A warning or impact at either endpoint blocks booking. If the destination closes before arrival and remains closed when the shuttle arrives, the passenger waits aboard and returns without a visit or bond point.

Travelers keep their housing and employment. They cannot migrate or join home gatherings while away and do not count toward local shelter occupancy. Saving and reloading or importing a town resumes a valid trip without repeating the fare or introduction. Older saves start with an idle shuttle and zero visits.

### Transport dashboard

Open **Passenger network → Transport dashboard** to buy upgrades and check demand. Each extra shuttle costs 60 credits, 6 alloy and 2 goods. Buy the second between trips to install separate arrival pads. Two shuttles offer a departure every 30 seconds and three offer one every 20 seconds. This also increases potential automatic power spending. Each trip still costs 3 power and preserves the 40-power reserve.

Expand a terminal for 30 credits and 3 alloy. Expand both ends of a route to increase scheduled capacity from three to five. Manual bookings still send one resident. Each settlement can originate one active trip and receive one other trip at a time. Both gates remain reserved until the round trip ends. Select an active flight to see its passengers or follow its shuttle. If the destination delegate is traveling, a resident present at the site hosts the visitors. An empty site grants no introduction.

Route cards show interest for the next scheduled direction. Lifetime totals combine both directions. Flights and boarded passengers count at departure. Arrivals count people who reach an open destination. Left behind counts excess requests on scheduled flights that departed. Skips count unused slots, with busy shuttles or gates shown separately when there was demand. Older saves begin with one shuttle, standard terminals and no historical traffic data. Paid trips resume and imports retain purchased hardware.

### Dispatch policies

Choose a **Dispatch policy** in the transport dashboard. The policy only affects routes you schedule. Slot spacing, fares and the power reserve stay the same.

- **Fixed rotation** follows the timetable in order. This is the default for earlier saves and imports.
- **Passenger demand** chooses the available route that can board the most riders. Longer queues break ties.
- **Commuter reliability** prioritizes renewals, then other job matches on routes with commuter priority. Passenger demand breaks ties.

The two adaptive policies can substitute a ready route when a gate is busy, a site closes or nobody wants to travel. A ready pair that has waited two slots gets priority, with ties settled in queue order. An idle direction with no interest and no departing flight reverses after two passes so the opposite direction can attract riders. The forecast can change until dispatch. A route switch counts when a substitute flight launches.

Network and route reliability show fulfilled work trips divided by resolved requests. A scheduled job match counts as fulfilled when a worker starts or renews the assignment. Missed requests include skipped departures, insufficient seats, closed destinations and jobs that disappeared before arrival. A deferred route is still waiting. In-flight requests enter the calculation at arrival.

### Intercity commuting

Schedule a route, then turn on **Commuter priority** in **Economy → Regions → Passenger network**. The switch applies to both directions of that pair. Check the outbound and inbound job matches. A settlement with job seekers can supply workers to a partner with more jobs than beds. Local residents and new local hires keep first claim on positions.

Seats go first to workers renewing assignments, then to new matches, then to social visitors. The normal fare and reserve apply. Manual trips remain social. Arriving commuters meet the delegate and start a 120-second assignment if the job is still available. A closed destination cannot start or renew an assignment.

The passenger panel lists active workers, destinations and remaining time. Commuters keep their original beds and cannot migrate during the assignment. Each fills one job at the destination and contributes the corresponding freight or factory speed bonus. The home settlement counts them as employed elsewhere. New local jobs, new housing at the destination or workshop closures can end an assignment early.

A single route can renew assignments continuously. Skipped departures and additional routes can leave gaps between shifts. Turning off priority stops new bookings for work. Paid journeys and current assignments continue. Older schedules start with priority off.

## Regional emergencies

Build an outpost, open **Economy → Regions** and choose **Enable emergencies**. The first dust storm warning starts immediately. The Economy button shows the countdown even when the panel is closed. The regional panel names the affected settlement and available responders.

Choose **View incident** to leave an interior and center the map on the affected site. A pulsing yellow diamond marks a warning. It turns red at impact. Dust sweeps across the platform during storms. Tremors shake the platform and scatter debris. These effects stay outside settlement interiors.

Each incident gives 20 seconds of warning. Without a response, disruption lasts 45 seconds by default.

- A dust storm grounds new outbound cargo drones at one site. Airborne drones finish their flights.
- A tremor pauses one mill. The current batch resumes at the same point when service returns.

Send two spare service kits during the warning to prevent disruption, or during the incident to restore service immediately. The affected settlement or a partner with an active mutual-aid agreement can respond. Each keeps its normal service reserve, including the extra kit held under a Loyal delegate. No town credits or train cargo are spent.

After dispatch, choose **View response team** to see two robots deliver kits, service the platform and leave. This 16-second animation resumes on reload. Service returns immediately when you dispatch the kits, and the crew finishes even if you turn off future incidents.

After a response or natural recovery, the next scheduled warning comes after 120 seconds of active play. Scheduled hazards alternate and rotate through developed sites in map order. A cascade can cause an earlier warning. **Stop future emergencies** lets a current warning or incident finish and pauses the interval before the next warning. Reloading resumes the schedule. Importing a town disables future incidents while preserving any current one. Emergencies start disabled on new and older towns.

### Cascades and evacuation

During a regional emergency, check **Economy → Regions** for the name of any settlement at risk downstream. If the outage ends naturally, the same hazard spreads along an active auto-send, barter or factory contract link when the destination has no inputs and no cargo is on its way. The destination receives a fresh 20-second warning. This secondary incident cannot spread again. Dispatching a response, replenishing the destination, evacuating the affected settlement or stopping future emergencies prevents the cascade.

Choose **Evacuate to sheltered bays** during a warning or outage to send everyone at the affected site to their assigned berths. The mill, gatherings and migration pause until the incident ends. Residents keep their jobs, homes and relationships. Routine kit service, trains and airborne cargo continue. You can still send a response to end the evacuation early. Residents resume their routines automatically at the all-clear.

Open **Disaster history** to see the last 12 resolved incidents, newest first. The totals cover those records only. Each entry shows outage seconds, how many residents sheltered, where a cascade started and which settlement supplied kits. A response during the warning records zero outage seconds. The dashboard retains records across saves and imports. Older saves start with no detailed history.

### Emergency preparedness

Open **Economy → Regions → Emergency preparedness** after building an outpost. Each settlement can purchase two improvements in order. Payment and construction are immediate. Purchases must leave at least 40 credits, 4 alloy and 1 good.

| Improvement | Cost | Effect |
| --- | --- | --- |
| Response station | 35 credits and 3 alloy | Adds a response bay and unlocks automatic dispatch |
| Backup systems | 30 credits, 3 alloy and 1 good | Reduces the next storm or tremor outage from 45 to 20 seconds |

Choose a response policy per station. **Manual** is the default. **Local only** authorizes the station to use two of its own spare kits. **Local and aid partners** also authorizes it to send or receive emergency kits through active mutual-aid agreements with other stations on that same setting.

You can still send kits manually during the warning. When it ends, automatic dispatch checks reserves after resident service and routine aid. The affected settlement responds first if it can. Otherwise, the eligible partner with the largest surplus responds. The ledger identifies the supplier. If nobody can respond, you can still dispatch manually during the outage.

Backup systems work under every policy. The outage length is set at impact. Installing backup systems during an outage leaves the current timer unchanged. Reloading keeps stations and policies. Importing keeps buildings and resets every policy to **Manual**.

## Factories and intercity contracts

Open **Economy → Regions → Factories and contracts**. Build one factory per developed site for 45 credits, 4 alloy and 1 good. Develop the destination and disable auto-send and barter on the shipping link before signing. A contract covers three shipments. The offered price per shipment is the local two-export sale price plus 4 credits and up to 3 more for residents missing service at the destination. Signing locks the price for all three deliveries.

| Factory site | Exports packed | Product | Receiving mill |
| --- | --- | --- | --- |
| Copper Ridge | 2 alloy | Alloy coils | Relay Basin |
| Relay Basin | 2 goods | Component kits | Glass Flats |
| Glass Flats | 2 power | Power cells | Copper Ridge |

The factory takes two exports when it starts a package. Base packing takes 15 active seconds and pauses during evacuation or a local tremor. The drone waits for two free input slots and storm clearance. Each shipment delivers two inputs to the next mill after 12 seconds, or 8 with a joint depot. **Supply network → Follow cargo drone** tracks the flight. On arrival the town receives the locked price and a ledger entry. Contract deliveries do not count as paid train trips.

**Cancel unshipped orders** stops new packages and launches. A package already in production finishes and waits for the next contract. Airborne shipments still deliver and pay once. Reloading resumes contracts. Importing a town cancels unshipped orders while preserving buildings, work in progress, packed stock, airborne deliveries and earnings. Older saves start without factories.

### Industrial employment and upgrades

In **Factories and contracts**, select an upgrade on a built factory. The basic line works automatically. Each machine adds a job that can be filled by a local resident or an incoming commuter. Existing freight and workshop jobs take priority.

| Purchase | Cost | Effect |
| --- | --- | --- |
| Packing press | 30 credits and 3 alloy | First operator job |
| Robotic loader | 50 credits, 5 alloy and 1 good | Second operator job after the press |
| Warehouse racks | 25 credits and 2 alloy | Four extra input slots and four extra export slots |

Each filled factory job adds 25 percentage points to packing speed. Zero, one and two operators take 15, 12 and 10 seconds per package respectively. Staffing changes affect only the remaining work. Order prices and shipment sizes stay fixed. To expand storage, first build the warehouse under **Regional infrastructure**.

Open **Factory profitability** for regional and site totals. Net credits equal delivered contract earnings minus the credit cost of each factory, its machinery and its racks. Pending revenue includes signed shipments and cargo in flight. It enters earnings on delivery. Materials, shared warehouse construction and other town expenses are excluded. Older factories keep their existing earnings and start with no upgrades.

### Automatic contracts and shortages

Under **Factories and contracts**, choose **Auto-renew** and set a minimum of 9–19 credits per shipment. An idle factory signs its first qualifying offer automatically. After the last shipment arrives, it checks the latest bid for another three shipments. A lower bid keeps the factory waiting. Turn off auto-send and barter first.

Changing the minimum or choosing **Off** leaves signed orders intact. **Cancel orders and auto-renew** also cancels unshipped orders. Local saves remember the minimum. Older saves and imported towns default to **Off**.

The forecast shows how many unshipped packages the site can finish with current supplies. An idle factory previews the next order. Packing time includes mill work and assumes steady staffing and immediate dispatch. Incoming materials, interruptions and delivery time are excluded. A shortage names the missing input and quantity. The section header counts affected sites with active orders or automation.

## Regional supply network

Under **Economy → Regions → Supply network**, use **Auto-send** on each developed link. All three links together keep the mills supplied. Regional transfers run independently of paid trains. Automatic dispatch uses no town resources and earns no freight trips.

| Site | Consumes | Produces | Destination |
| --- | --- | --- | --- |
| Copper Ridge | 1 power | 2 alloy | Relay Basin |
| Relay Basin | 1 alloy | 2 goods | Glass Flats |
| Glass Flats | 1 good | 2 power | Copper Ridge |

Each new or legacy mill starts with two inputs. A batch takes 30 active seconds. Input and output each have six storage slots, ten with a warehouse or fourteen with warehouse racks. Production waits for inputs or space. With dispatch enabled, a mill sends two units when its destination has at least two free input slots. A standard cargo flight takes 12 seconds. Choose **Follow cargo drone** on the sending card during flight. The camera returns to the map on delivery or when you press Escape. Saved flights resume from their recorded position. Stopping dispatch lets it finish. Reloads preserve transfers and automation. Imports preserve shipments but switch off future dispatches. Production and transfers pause offline.

### Barter agreements and joint depots

Develop both ends of a link and open **Economy → Regions → Supply network**. Stop auto-send on the sending mill, then choose **Sign barter agreement**. The two dispatch modes are mutually exclusive. When the receiving mill has at most one input and can spare a kit, the sending mill dispatches two exports. It receives one service kit at launch and needs room in its eight-kit store. The buyer keeps enough for its next service plus one extra under a Loyal delegate. Neither town credits nor paid freight trips change.

With an agreement in place, choose **Build joint depot** to spend two exports from each mill immediately. If either mill lacks stock, neither pays. After 20 seconds of active play, new flights on that link take eight seconds, including auto-send flights. An airborne drone keeps its original arrival time.

**End barter** stops new exchanges. Construction and flights already paid for finish normally. Reloading preserves agreements. Importing a town disables future barter and keeps paid projects, depots, exchanges and cargo in transit.

**Regional market.** Buy one input for a mill or sell two exports from its warehouse. The buttons show the total town credit cost or payout. Purchases cost more when local supplies run low, population grows or residents miss service. Export prices rise when output is scarce or the next settlement needs supplies. Incoming cargo reserves two slots and counts toward destination supply. An outdated price is rejected and the ledger records completed trades.

**Resident upkeep.** Every 60 active seconds, each household and each independent resident needs one service kit. Households are served first. The shortage count reports individual residents who missed service. Each settlement starts with eight kits. When the stock falls short, the settlement converts one spare input into eight kits, protecting the last input for the mill. A missed service reduces satisfaction by up to 25 points in proportion to unmet demand until the next service check. Supply cards show the stock, next demand, countdown and last shortfall. Buy extra inputs before the next check or enable deliveries upstream.

Six completed batches open a community hall, visible on the south platform, and increase local freight production speed by 15 percentage points. The satisfaction score starts at 40. Available inputs add 25, adequate housing 10, full employment 15 and a hall 10. When no job seekers are available, a supplied district with an open job and bed may attract an employed worker from a district with no inputs or missed service if the destination scores at least 30 points higher. The last operator stays.

## Watch a shift

Open the clock in the bottom-left corner. **Follow crew** tracks a worker, prioritizing emergency responders and then couriers. Click the tracking label or press Escape to return to the map. **Breakdown drill** stops manufacturing and calls two robots to different sides of the factory. Both must stay at their stations together for five simulated seconds by default. Production also triggers faults automatically after 26 seconds of active operation.

The factory produces a shipment every 12 seconds by default and pauses when three are waiting. A courier picks up one shipment and transports it to the warehouse. The carried package has a Rapier collider that can contact balls. The factory and warehouse belts show production and unloading progress. Cargo is attached automatically at the loading stop.

Select a robot to see its shift, personality, battery, wear, current task and recent events. Low batteries and worn actuators trigger visits to charging or maintenance stops. Robots can interrupt a routine visit to take an urgent job. Fresh default rosters include specialists. Saved rosters keep their existing robot types.

## Manage the economy

Open **Economy** in the upper left of the town map. New towns and older saves start with 180 credits, 110 power, 20 alloy, 4 finished goods and 2 crates. No AI connection is required.

- **Market** trades power in lots of 10, alloy in pairs and goods individually. Prices vary with inventory and simulated time. If a quote changes before purchase, check the updated price and try again.
- **Build** lets you select a facility and an empty plot. When no plots are available, open a free sector if the map has room. Construction spends resources immediately. Removing a facility ends its benefit without a refund. Custom buildings remain free.
- **Ledger** shows the eight most recent trades, deliveries and builds.

| Facility | Credits | Alloy | Goods | Effect |
| --- | ---: | ---: | ---: | --- |
| Solar terrace | 75 | 6 | 1 | Adds up to 0.7 power per second in clear daylight |
| Alloy works | 95 | 8 | 2 | Adds 65% of the base recycling rate |
| Battery bank | 60 | 5 | 1 | Adds 90 to the base capacity of 180 |

Robots, vehicles and the factory share stored power. The grid supplies 0.18 power per second plus up to 1.2 from sunlight before upgrades. Recycling recovers one alloy every seven seconds until inventory reaches 60. Assembly pauses when the town lacks the 2 alloy and 6 power needed for a crate. Each warehouse delivery normally earns 5 credits and adds one finished good to sell or use in construction.

## Resume a town

Open **Economy → World** to check the last local save and progress toward the next town level. Every 25 warehouse deliveries earns a 50-credit bonus. Existing delivery totals count toward the level. Bonuses are paid when a delivery crosses a milestone.

The browser saves town edits, resources, clock and weather, factory wear and faults, and the outdoor crew. Trades, construction and deliveries save immediately. Routine production saves every five simulation seconds. Closing or hiding the page also requests a save. If another tab changes the save, export your current copy before reloading to use the newer town.

- **While away** shows net changes after at least ten seconds away. Up to eight hours of power generation, recycling and assembly run on return. The clock follows its previous play or pause setting. The factory stops for faults, shortages or three waiting crates. Repairs and deliveries require the active simulation. The first load of an older save starts tracking time from that visit.
- **Crew recovery** restores outdoor positions where navigable, charge, wear, job counts, recent events and visit history. Robots resume work by routing to the saved destination. Visits restart at the entrance, and cooperative repairs restart their joint work timer. Vehicle trips restart and their cargo returns to stock. Loose physics objects and indoor positions are temporary.
- **Export town** downloads a JSON file containing town data and robot activity. AI provider settings and keys stay on the original device. Transfer this file to another browser and choose **Import town**. Confirming a valid import replaces the local town and reloads the page. Export a backup first if you want to keep both towns. Transfers are manual and do not merge changes.

## Watch the crew work together

Open **Economy → Crew** to see the current grid survey, follow a participant and review the crew's next construction proposal. This works locally without AI credentials.

- Select a robot to see its goal, completed goals and most frequent partner. Technicians start with repairs, couriers with deliveries and scouts with surveys. After three successes, the robot moves to the next goal. Dispatch weighs goals and experience together with distance, shift, specialist skills and requested jobs.
- Two robots survey separate stations near the labs. They must both stay in place for four simulated seconds. Moving away interrupts the scan. A completed survey normally starts a 40-second cooldown. Surveys and joint repairs strengthen partnerships, making future assignments together more likely.
- The crew proposes solar power when reserves run low, alloy production when supplies are scarce and battery storage near capacity. Otherwise it favors the least common facility. Approving a proposal fixes the project for one build after the next completed survey. You can cancel until construction. The crew waits for sufficient resources and the main map view, then uses the first free plot or opens a free sector if possible. Construction follows the same pricing and map rebuild rules as a manual build.
- Goals, partnerships, active survey assignments and approvals survive local reloads. A resumed scan requires four seconds together again. Imported saves clear construction approvals. No construction or survey work takes place offline.

## Follow town decisions

Open **Economy → Council** to see the leader, election returns, policy votes and district bonuses. **Follow leader** tracks the elected robot when it is outdoors. The leader keeps working during its term.

Every 180 active simulation seconds, each occupation nominates its most experienced robot. Each outdoor roster member votes once, weighing shared goals, traits, shift, previous partnerships and experience. The highest vote count wins. Experience and then robot ID settle ties. Removing the leader triggers an election.

Every 60 seconds, robots vote on a work priority. Robots on the leader's shift support the leader's current goal. Other robots favor their own goals. Methodical robots prioritize current faults and shortages. The leader's agenda wins a tie if it is among the top choices.

| Policy | Effect during play |
| --- | --- |
| Maintenance | Joint repairs need 4 seconds instead of 5 |
| Manufacturing | A crate takes 10 seconds instead of 12 |
| Exploration | New survey cooldowns last 25 seconds instead of 40 |

The north, central and south rows extend across map expansions. Use **Build** to choose a plot. A northern solar terrace adds 0.14 extra power per second at peak sunlight. Central alloy works add 0.02 extra alloy per second. A southern battery bank adds 18 extra capacity. These bonuses stack and continue while away. Select a district in the Council tab to center the map on a matching facility or the district center. Votes never authorize construction.

The first event starts after 20 active seconds. Further events start 90 seconds apart and last 30 seconds. Low power favors emergency support (+0.8 power per second), low alloy favors a salvage drive (double recovery), and trade fairs pay 4 extra credits per delivery. Events do not repeat consecutively. The active event appears on the Economy button. Event timers, terms and votes resume from saves. Temporary event and policy effects pause during offline production.

## Optional AI decisions

Local dispatch works offline. **Ask AI for next job** sends the selected robot's identity and shift report, including recent events, to the existing [agent service](agent-service/README.md). The service recalls and records the exchange in that robot's Cognee session. The app accepts only a listed job and treats the response as a preference subject to safety and availability. Set up the server credentials before using this control. No background model calls are required.

## Development checks

- `npm run verify:regional-council` checks quorum, voting, approvals, stale proposals and save recovery.
- `npm run verify:diplomacy` checks elections, migration, talks, aid reserves, reputation, disputes, mediation and save compatibility.
- `npm run verify:assembly-view` checks the assembly controls and an automatic transfer in Chromium.
- `npm run verify:community` checks meetings, friendships, household formation, migration and save recovery.
- `npm run verify:community-view` checks gatherings and the resident picker in Chromium. Add `-- --festival` to check booking, lanterns and the Host bonus.
- `npm run verify:construction` checks the infrastructure board, stage permissions and the exterior construction view in Chromium.
- `npm run verify:planning` covers stage gates, infrastructure, construction animation, demand, competing plans, reserves, cancellation, manual overrides, reloads and import safety.
- `npm run verify:barter-view` exercises the agreement and depot controls in Chromium.
- `npm run verify:industry` checks factory costs, pricing, contract deliveries, supply interruptions, cancellations and saves.
- `npm run verify:industry-view` checks the factory panel, construction, signing and cancellation in Chromium.
- `npm run verify:supply` checks barter, joint depots, supply cycles, capacity, regional prices, resident upkeep, drone recovery, growth, migration and paid freight across reloads.
- `npm run verify:population` checks legacy residents, employment, housing, migration, freight and transfers.
- `npm run verify:city` uses Chromium to check a regional purchase, cargo drone camera, cutaway controls, workshop and reload.
- `npm run verify:cascade-view` checks a downstream warning, evacuation, dispatch and the history dashboard in Chromium.
- `npm run verify:preparedness-view` checks station construction, upgrades, policy selection and automatic response in Chromium.
- `npm run verify:dispatch` checks policy ranking, congestion, fairness and commuter outcomes.
- `npm run verify:shuttle-fleet` checks transport purchases, capacity, concurrent flights, gate reservations, statistics and saves.
- `npm run verify:commuting` checks job matching, capacity, production, renewal, expiry, closures and saves.
- `npm run verify:passengers` checks schedules, demand, capacity, fares, flight timing, bonds, migration, emergencies and save compatibility.
- `npm run verify:passengers-view` checks booking, itinerary and shuttle camera controls in Chromium.
- `npm run verify:emergencies` checks hazard rotation, supply timing, stock protection, response permissions and saves.
- `npm run verify:emergencies-view` checks alerts, camera focus, partner dispatch, the response team and opt-out in Chromium. Add `-- --storm` or `-- --quake` to capture an impact.
- `npm run verify:region` checks development, parallel rail shipments, power reserves, reloads and imports.
- `npm run verify:missions` checks exploration, rescue flights, recruitment, resource rewards, cooldowns, save recovery and automatic dispatch.
- `npm run verify:audio` uses Chromium to render stereo audio offline and check panning, silence, machine shutdown, footsteps, rain and music.
- `npm run verify:cinema` checks camera paths, terrain clearance, rotor animation and robot poses.
- `npm run verify:council` checks elections, leadership changes, votes, events, districts and save recovery.
- `npm run verify:society` tests paired work, goal rotation, relationships, permit spending and import safeguards.
- `npm run verify:world` checks offline limits, factory faults, courier recovery, milestone rewards, conflicting saves and imports.
- `npm run verify:economy` tests stock, shortages, trading, construction, facility effects and save migration.
- `npm run verify:operations` tests rigs, dispatch, cooperative repair, cargo, charging, service and simulated agent responses.
- `npm run verify:simulation` tests Rapier interactions, weather, building visits and map expansion.
- `node scripts/verify-forest.mjs` checks wind and tree geometry.
- `npm run verify` checks the running town with Playwright Chromium.

The generated robot, turbine and tree geometry is checked in. To rebuild it with Blender 4.3, run the following commands from the repository root.

```sh
blender -b -t 2 --factory-startup -P scripts/wind-farm.py
blender -b -t 2 -P scripts/robot-parts.py
blender -b -t 2 --factory-startup -P scripts/trees.py
```

## Transport and cameras

Select **Play cinematic tour** in the clock panel to loop through five eight-second shots. The camera passes the northern turbines, follows the main avenue, looks across the assembly district, circles the data core and pulls back over the sector. Choose **Next shot** to skip ahead or press Escape to return to the map. The simulation continues with your current weather and time settings. The wind farm is scenery and does not change power production.

Open the clock panel and choose **Truck**, **Taxi**, **Service** or **Drone**. The chase camera follows that vehicle and displays its activity. Press Escape or click the tracking label to return to the previous map view. The fleet readout counts completed rides, road shipments and air shipments since the last fleet rebuild.

- A truck collects unreserved factory stock and unloads it at the warehouse. A drone flies a three-stop circuit between the drone port, factory and warehouse. Both contribute to the warehouse total alongside robot couriers.
- The service van visits the factory to slow wear or assist an ongoing repair. A breakdown still requires both technicians.
- Taxis meet nearby available robots at curbside stops, carry them to another stop and release them back to the street. Each eastward expansion adds another taxi loop.
- Ground vehicles follow fixed lane circuits. A junction admits one vehicle at a time, with alternating five-second green phases and one second of all-red clearance. Vehicles brake for pedestrians and creep forward after a prolonged blockage. Rapier handles contact with robots and balls. Vehicle batteries recharge at marked stops.

## Graphics

**Auto** starts at Balanced and adapts to measured frame rate. Choose a fixed mode to override it. The graphics controls affect outdoor rendering.

| Mode | Rendering |
| --- | --- |
| Eco | Reduced resolution, contact shadows, signals and illuminated buildings |
| Balanced | Screen-space ambient occlusion, bloom, lamp light on pavement and nearby moving robot shadows |
| High | Higher pixel density, shadow-mapped light shafts, moving fog and rippled planar reflections on wet roads |

For the clearest reflections, set graphics to High, select Rain, move the clock to evening and follow the truck. High can be expensive on software WebGL. The simulation runs in all three modes.

Use `npm run verify:transport` to check lane separation, signal timing, charging, passengers, deliveries, expansion and quality adaptation. Regenerate the included rooftop cooling machinery with `blender -b -t 2 -P scripts/roof-plant.py`.
