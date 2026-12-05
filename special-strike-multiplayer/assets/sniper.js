export const SNIPER = {
holdType: "ar2",
name: "Sniper Rifle",
attachment: "1",
attachmentRotation: [0, Math.PI/2, 0],
muzzleFlash: "1",
shellEject: "2",
behavior: {
magazineSize: 5,
damage: 100,
fireCooldownMs: 1000,
reloadSpeed: 1,
pellets: 1,
spread: 0,
isSniper: true,
zoomFov: 10
},
anim: {
deploy: "awp_draw",
idle: "awp_idle",
shoot: ["awp_fire"],
reload: "awp_reload"
},
model: "./assets/sniper/v_snip_awp.mdl",
fireSound: "./assets/sounds/sniper.ogg"
};
