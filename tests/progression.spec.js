import { createDefaultProgression, recordGameResult, SUIT_TARGETS } from "../src/shared/progression";

describe("progression", () => {
	it("tracks per-mode records and keeps top score ordering", () => {
		let progression = createDefaultProgression();
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 650,
			moves: 120,
			elapsedMs: 180000,
			seed: "seed-1",
			timestamp: 1
		});
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 700,
			moves: 140,
			elapsedMs: 220000,
			seed: "seed-2",
			timestamp: 2
		});

		expect(progression.byMode[1].highScores.bestPoints[0].points).toBe(700);
		expect(progression.byMode[1].completedGames).toBe(2);
		expect(progression.byMode[1].wins).toBe(2);
	});

	it("unlocks milestones and elite achievement at threshold", () => {
		let progression = createDefaultProgression();
		for (let i = 0; i < 20; i += 1) {
			progression = recordGameResult(progression, {
				mode: 2,
				won: i < 20,
				points: 500 + i,
				moves: 100,
				elapsedMs: 100000,
				seed: `s-${i}`,
				timestamp: i
			});
		}

		expect(progression.achievements.wins10).toBe(true);
		expect(progression.achievements.elite95After20).toBe(true);
		expect(progression.achievements.wins100).toBe(false);
	});

	it("unlocks efficient for a win in 100 moves or fewer, but not for a loss", () => {
		let progression = createDefaultProgression();
		const game = { mode: 1, points: 600, elapsedMs: 300000, timestamp: 1 };

		progression = recordGameResult(progression, { ...game, won: true, moves: 101, seed: "win-101" });
		expect(progression.achievements.efficient).toBe(false);

		progression = recordGameResult(progression, { ...game, won: false, moves: 50, seed: "loss-50" });
		expect(progression.achievements.efficient).toBe(false);

		progression = recordGameResult(progression, { ...game, won: true, moves: 100, seed: "win-100" });
		expect(progression.achievements.efficient).toBe(true);
	});

	it("unlocks per-suit speed and moves achievements only for the matching mode", () => {
		let progression = createDefaultProgression();
		const target = SUIT_TARGETS[4];

		progression = recordGameResult(progression, { mode: 4, won: true, points: 600, moves: target.moves + 1, elapsedMs: target.timeMs + 1, seed: "slow", timestamp: 1 });
		expect(progression.achievements.speed4).toBe(false);
		expect(progression.achievements.moves4).toBe(false);

		progression = recordGameResult(progression, { mode: 4, won: false, points: 100, moves: 10, elapsedMs: 1000, seed: "loss", timestamp: 2 });
		expect(progression.achievements.speed4).toBe(false);
		expect(progression.achievements.moves4).toBe(false);

		progression = recordGameResult(progression, { mode: 4, won: true, points: 600, moves: target.moves, elapsedMs: target.timeMs, seed: "fast", timestamp: 3 });
		expect(progression.achievements.speed4).toBe(true);
		expect(progression.achievements.moves4).toBe(true);
		expect(progression.achievements.speed1).toBe(false);
		expect(progression.achievements.moves2).toBe(false);
	});

	it("tracks current and best loss streaks", () => {
		let progression = createDefaultProgression();

		for (let i = 0; i < 3; i += 1) {
			progression = recordGameResult(progression, {
				mode: 4,
				won: false,
				points: 100,
				moves: 200,
				elapsedMs: 120000,
				seed: `loss-${i}`,
				timestamp: i
			});
		}

		progression = recordGameResult(progression, {
			mode: 4,
			won: true,
			points: 500,
			moves: 120,
			elapsedMs: 90000,
			seed: "win-breaker",
			timestamp: 99
		});

		expect(progression.byMode[4].currentLossStreak).toBe(0);
		expect(progression.byMode[4].bestLossStreak).toBe(3);
		expect(progression.byMode[4].currentWinStreak).toBe(1);
	});

	it("excludes losses from high-score lists, even with a fast/low-move/high-point loss", () => {
		// Regression: an abandoned game recorded as a loss with a very short
		// elapsed time was polluting the "Fastest Wins" high-score list because
		// insertScore ran unconditionally regardless of result.won.
		let progression = createDefaultProgression();
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 600,
			moves: 150,
			elapsedMs: 200000,
			seed: "real-win",
			timestamp: 1
		});
		progression = recordGameResult(progression, {
			mode: 1,
			won: false,
			points: 900,
			moves: 5,
			elapsedMs: 27000,
			seed: "abandoned-loss",
			timestamp: 2
		});

		const { highScores } = progression.byMode[1];
		expect(highScores.fastestTime.some((entry) => entry.seed === "abandoned-loss")).toBe(false);
		expect(highScores.bestPoints.some((entry) => entry.seed === "abandoned-loss")).toBe(false);
		expect(highScores.leastMoves.some((entry) => entry.seed === "abandoned-loss")).toBe(false);
		expect(highScores.fastestTime).toEqual([
			expect.objectContaining({ seed: "real-win", elapsedMs: 200000 })
		]);
	});

	it("records each win's rank in the lists it made, null when it missed the top 10", () => {
		let progression = createDefaultProgression();
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 700,
			moves: 140,
			elapsedMs: 220000,
			seed: "earlier",
			timestamp: 1
		});
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 650,
			moves: 120,
			elapsedMs: 180000,
			seed: "latest",
			timestamp: 2
		});

		expect(progression.lastGame.positions).toEqual({ bestPoints: 2, fastestTime: 1, leastMoves: 1 });

		for (let i = 0; i < 10; i += 1) {
			progression = recordGameResult(progression, {
				mode: 1,
				won: true,
				points: 1000 + i,
				moves: 50,
				elapsedMs: 100000,
				seed: `filler-${i}`,
				timestamp: 10 + i
			});
		}

		// Slowest, lowest-scoring, most-moves win: pushed out of all three top-10 lists.
		progression = recordGameResult(progression, {
			mode: 1,
			won: true,
			points: 1,
			moves: 300,
			elapsedMs: 300000,
			seed: "slow",
			timestamp: 99
		});
		expect(progression.lastGame.positions).toEqual({ bestPoints: null, fastestTime: null, leastMoves: null });

		progression = recordGameResult(progression, {
			mode: 1,
			won: false,
			points: 0,
			moves: 1,
			elapsedMs: 1,
			seed: "loss",
			timestamp: 100
		});
		expect(progression.lastGame.positions).toBeNull();
	});

	it("elite95After20 achievement does not regress once unlocked", () => {
		// Regression: elite95After20 was reassigned every game after 20 were complete,
		// revoking the achievement if win rate fell below 95%.
		// It should remain unlocked once achieved, following the pattern of other
		// single-event achievements like noHintHero and comeback.
		let progression = createDefaultProgression();

		// 20 wins to achieve 100% win rate and unlock elite95After20
		for (let i = 0; i < 20; i += 1) {
			progression = recordGameResult(progression, {
				mode: 1,
				won: true,
				points: 500 + i,
				moves: 100,
				elapsedMs: 100000,
				seed: `win-${i}`,
				timestamp: i
			});
		}

		expect(progression.achievements.elite95After20).toBe(true);

		// 2 losses drop win rate to 18/22 = 81.8%, below 95%
		progression = recordGameResult(progression, {
			mode: 1,
			won: false,
			points: 100,
			moves: 200,
			elapsedMs: 150000,
			seed: "loss-1",
			timestamp: 20
		});

		progression = recordGameResult(progression, {
			mode: 1,
			won: false,
			points: 100,
			moves: 200,
			elapsedMs: 150000,
			seed: "loss-2",
			timestamp: 21
		});

		// Achievement should still be true, not revoked
		expect(progression.achievements.elite95After20).toBe(true);
	});
});