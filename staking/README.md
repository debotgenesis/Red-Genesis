# R3D stake lock

This GPL-3.0 module adapts the stake lock from [Epoch Machine](https://github.com/epochmachine/epoch-svm). The R3D variant fixes the mint to $R3D and uses a separate position PDA seed. Deposits lock tokens in a program-controlled associated account. A request starts a seven-day cooldown for the full position. Withdrawals return tokens after the on-chain clock reaches the unlock time.

Build from this directory with `cargo build-sbf`. Deploy with a dedicated funded payer and configure the verified executable program address as `R3D_STAKING_PROGRAM` on the web backend. Check deployed bytecode and test deposit, cooldown and withdrawal before enabling the program for users.
