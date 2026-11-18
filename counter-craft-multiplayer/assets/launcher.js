export const LAUNCHER = {
holdType: "shotgun",
name: "Grenade Launcher",
attachment: "1",
attachmentRotation: [0, Math.PI/2, 0],
muzzleFlash: "1",
shellEject: "",
behavior: {
magazineSize: 1,
damage: 200,
fireCooldownMs: 1000,
reloadSpeed: 1,
pellets: 1,
spread: 0,
projectile: "grenade"
},
anim: {
deploy: "rpg7_draw",
idle: "rpg7_idle",
shoot: "rpg7_fire1",
reload: "rpg7_reload"
},
model: "./assets/launcher/v_tac_rpg7.mdl",
fireSound: "./assets/launcher/v_tac_rpg7.ogg"
};
