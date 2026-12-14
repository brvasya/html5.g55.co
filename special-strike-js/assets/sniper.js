export const SNIPER = {
holdType: "ar2",
name: "Sniper Rifle",
behavior: {
magazineSize: 5,
damage: 100,
fireCooldownMs: 1000,
reloadMs: 110 / 30 * 1000,
reloadAfterCooldown: true,
pellets: 1,
spread: 0,
isSniper: true,
zoomFov: 10
},
model: "./assets/sniper/w_snip_awp.mdl",
fireSound: "./assets/sounds/sniper.ogg"
};
