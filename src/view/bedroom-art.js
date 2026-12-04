import * as T from 'three';
import kobePosterUrl from '../assets/room/poster-kobe.jpg?url&inline';
import pgPosterUrl from '../assets/room/poster-paul-george.jpg?url&inline';

// Real basketball star posters on the bedroom wall.
// Photo credits (Wikimedia Commons):
// - Kobe Bryant #24 (Lakers, CC BY-SA 2.0, Keith Allison): File:Kobe Bryant Drives2.jpg
// - Paul George #24 (Indiana Pacers, CC BY-SA 3.0): File:Paul George Pacers.jpg
const loader = new T.TextureLoader();

function print(url) {
  const map = loader.load(url);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;

  // Slim matte-black wall frame with full-bleed 5:7 NBA poster print
  const group = new T.Group();
  const frameMat = new T.MeshStandardMaterial({ color: '#18181c', roughness: 0.46, metalness: 0.16 });
  const backing = new T.Mesh(new T.BoxGeometry(0.72, 0.98, 0.024), frameMat);
  backing.castShadow = true; backing.receiveShadow = true;
  group.add(backing);
  const artwork = new T.Mesh(
    new T.PlaneGeometry(0.66, 0.924),
    new T.MeshStandardMaterial({
      map,
      emissive: '#ffffff',
      emissiveMap: map,
      emissiveIntensity: 0.17,
      roughness: 0.62,
    })
  );
  artwork.position.z = 0.0135;
  group.add(artwork);
  return group;
}

export function bedroomArt(room, windowGroup) {
  const court = print(kobePosterUrl), record = print(pgPosterUrl);
  room.add(court, record);
  court.position.set(-.64, 1.88, -2.322);
  record.position.set(.14, 1.78, -2.322);
  record.rotation.z = -.042;

  // Subtle dark watcher silhouette outside the window when insomnia deepens
  const figure = new T.Group();
  windowGroup.add(figure);
  figure.position.set(.22, .96, -.24);
  const dark = new T.MeshBasicMaterial({ color: 0x0f1222 });
  const head = new T.Mesh(new T.SphereGeometry(.125, 16, 12), dark); head.position.y = .57; figure.add(head);
  const body = new T.Mesh(new T.CapsuleGeometry(.145, .33, 4, 8), dark); body.position.y = .24; figure.add(body);

  return {
    update(level, t) {
      court.rotation.z = level >= 2 ? .22 : 0;
      record.position.y = 1.78 + (level >= 3 ? .30 + Math.sin(t * .8) * .08 : 0);
      figure.visible = level >= 3;
      figure.position.x = .22 + (level >= 4 ? Math.sin(t * .3) * .26 : 0);
    },
  };
}
