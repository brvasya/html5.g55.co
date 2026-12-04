export const SHOTGUN = {
holdType: "shotgun",
name: "Shotgun",
attachment: "3",
attachmentRotation: [0, Math.PI/2, 0],
muzzleFlash: "1",
shellEject: "2",
behavior: {
magazineSize: 8,
damage: 25,
fireCooldownMs: 400,
reloadSpeed: 1,
pellets: 6,
spread: 0.1,
},
anim: {
deploy: "draw",
idle: "idle",
shoot: ["shoot1"],
reload: ["start_reload", "insert", "after_reload"]
},
model: "./assets/shotgun/v_shot_xm1014.mdl",
fireSound: "./assets/shotgun/v_shot_xm1014.ogg"
};
