import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Studio meshes are authored in their parent tool's local physics coordinates.
// Single-mesh Studio assets have their physical axes and origin baked in.
// A missing image can yield a successful GLTF load with an untextured mesh.
export async function exhibitMesh(bench, name) {
  const scene=await loadToolModel(new GLTFLoader(), '/models/'+name+'.glb');
  const mesh=scene?.getObjectByProperty('isMesh',true);
  if(!mesh?.material?.map?.image) return null;
  bench?.ownedTex.push(mesh.material.map);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// Install before preparePart so the visible surfaces provide the pick points.
export function mountToolModel(workshop, target, model) {
  if (!model) return false;
  const textures = new Set();
  model.traverse(child => {
    if (child.isMesh && child.material.map) textures.add(child.material.map);
  });
  if (!textures.size) return false;
  workshop.ownedTex.push(...textures);
  target.traverse(child => {
    if (child.isMesh) {
      child.geometry.dispose();
      child.material.dispose();
    }
  });
  target.clear();
  target.add(model);
  return true;
}

export async function loadToolModel(loader, url) {
  try {
    return (await loader.loadAsync(url)).scene;
  } catch {
    // Older offline caches still contain a usable procedural version.
    return null;
  }
}
