export const SMG = {
holdType: "smg",
name: "SMG",
attachment: "1",
attachmentRotation: [0, Math.PI/2, 0],
muzzleFlash: "1",
shellEject: "2",
behavior: {
magazineSize: 50,
damage: 25,
fireCooldownMs: 90,
reloadSpeed: 1,
pellets: 1,
spread: 0.05,
},
anim: {
deploy: "draw",
idle: "idle",
shoot: "shoot1",
reload: "reload"
},
model: "./assets/smg/v_smg_p90.mdl",
fireSound: "./assets/sounds/smg.ogg"
};
