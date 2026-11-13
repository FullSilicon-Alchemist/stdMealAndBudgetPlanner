# Student Meal & Budget Planner

A responsive, single-page web app that helps a student plan a week of meals and keep food spending inside a weekly budget. Built with semantic HTML, CSS and vanilla JavaScript only 

## Live Deployment
Follow the [Live Demo Link](https://fullsilicon-alchemist.github.io/stdMealAndBudgetPlanner/) to see live demo

## Core Workflow



Set a budget -> add meals -> read the summary -> filter and adjust the plan.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, semantic sections, forms |
| `styles.css` | Variables, layout (Grid + Flexbox), responsive rules |
| `app.js` | State, calculations, filtering, DOM events |
| `README.md` | This file |

## Setup

No installation or build step is needed. Any modern browser (Chrome, Edge, Firefox, Safari) works.

**open directly**
1. Put all files in one folder.
2. Double-click `index.html`.


## How to use

1. **Budget:** enter a weekly amount (Rs 100 - Rs 100,000, steps of Rs 50) and press *Save budget*.
2. **Add a meal:** fill in name, day, meal type, cost and calories (prep time optional) and press *Add to plan*.
3. **Summary:** the status bar, progress meter, totals and the per-day table update instantly.
4. **Filter:** search by name, filter by day, type or maximum cost, and sort the list.
5. **Remove / reset:** use *Remove* on a card, *Clear all*, or *Reset sample data*.



## Manual test checklist

- Resize the browser from about 360px to 1400px: one column (mobile), two columns (tablet), side column plus main column (desktop).
- Add a meal with an empty name or a cost of -5: the browser blocks the form.
- Enter `   ` (spaces only) as a name: a custom error appears.
- Pick Monday + Dinner: the hint says the slot is taken; submit without *Replace* is refused; with *Replace* it swaps the meal.
- Raise meal costs or lower the budget below Rs 1,570: status turns amber, then red ("Over budget").
- Type `chai` in search: only matching meals show; type `zzz`: the empty message appears.
- Enter a negative max cost: the filter is ignored and an error is shown.
- Reload the page: your plan is still there. *Reset sample data* restores the originals.
- Keyboard only: Tab through every control, using the skip link first.

## Known limitations

- Data lives only in this browser and device (`localStorage`); clearing site data erases it.
- One meal per day + type slot; no editing of an existing meal (remove and re-add, or use *Replace*).
- Prices and calories are sample estimates, not live data.

## Next stage (with a server)

User accounts, saving plans to a database, shared hostel meal plans, and live price data would require a backend API.