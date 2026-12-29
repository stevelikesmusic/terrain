// Runs the real Creature and mesher in Node: only the browser's file loading is stubbed.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Creature } from '@src/creature';
import { height } from '@src/terrain';
GLTFLoader.prototype.loadAsync = async () => { const ms = ['ear', 'eye', 'lid', 'claw', 'horn', 'tooth', 'tongue', 'fan'].map(name => { const geometry = new THREE.BoxGeometry(); geometry.setAttribute('color', geometry.getAttribute('position').clone()); return { isMesh: true, name, geometry }; }); return { scene: { traverse: f => ms.forEach(f) } }; };
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
export { THREE, Creature, height };
