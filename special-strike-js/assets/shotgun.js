export const SHOTGUN = {
holdType: "shotgun",
name: "Shotgun",
behavior: {
magazineSize: 8,
damage: 25,
fireCooldownMs: 400,
reloadMs: { first: 20 / 30 * 1000, insert: 600, finish: 400 },
reloadAfterCooldown: true,
pellets: 6,
spread: 0.1,
},
model: "./assets/shotgun/w_shot_xm1014.mdl",
fireSound: "./assets/sounds/shotgun.ogg"
};
