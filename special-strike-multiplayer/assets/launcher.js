export const LAUNCHER = {
holdType: "shotgun",
name: "Grenade",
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
deploy: "deploy",
idle: "idle",
shoot: "throw",
reload: "deploy"
},
model: "./assets/launcher/v_eq_fraggrenade.mdl",
projectileModel: "./assets/launcher/w_eq_fraggrenade.mdl",
fireSound: "./assets/launcher/v_eq_fraggrenade.ogg"
};
