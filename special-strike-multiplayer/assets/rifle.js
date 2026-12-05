export const RIFLE = {
holdType: "ar2",
name: "Assault Rifle",
attachment: "1",
attachmentRotation: [0, Math.PI/2, 0],
muzzleFlash: "1",
shellEject: "2",
behavior: {
magazineSize: 30,
damage: 35,
fireCooldownMs: 120,
reloadSpeed: 1,
pellets: 1,
spread: 0.05,
},
anim: {
deploy: "ak47_draw",
idle: "ak47_idle",
shoot: "ak47_fire1",
reload: "ak47_reload"
},
model: "./assets/rifle/v_rif_ak47.mdl",
fireSound: "./assets/sounds/rifle.ogg"
};
