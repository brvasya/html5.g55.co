export const PISTOL = {
holdType: "pistol",
name: "Pistol",
muzzleFlash: "1",
shellEject: "2",
behavior: {
magazineSize: 10,
damage: 25,
fireCooldownMs: 200,
reloadSpeed: 1,
pellets: 1,
spread: 0.025,
},
anim: {
deploy: "glock_draw",
idle: "glock_idle",
shoot: "glock_firesingle",
reload: "glock_reload"
},
model: "./assets/pistol/v_pist_glock18.mdl",
fireSound: "./assets/sounds/pistol.ogg"
};
