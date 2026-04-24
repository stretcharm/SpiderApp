const { createDefaultProgression, recordGameResult } = require("../src/shared/progression");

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
});