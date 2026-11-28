# HomunculusExperience

- Owns modes `gate | world | inside`, optional `detail`, contact visibility and sound state.
- Starts in gate mode. Entry callbacks transition to world and preserve the chosen sound state.
- Escape closes contact/detail first, then returns from inside to world.
- Applies mode classes without mutating route history.
- Renders Contact above every other mode.

