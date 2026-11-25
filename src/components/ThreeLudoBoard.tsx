import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LudoGameState, PlayerColor } from '../shared/types';
import { getTokenGridCoord, COLOR_META } from '../shared/boardCoords';

interface ThreeLudoBoardProps {
  gameState: LudoGameState;
  onTokenClick: (tokenId: number) => void;
  isRolling: boolean;
  currentDice: number | null;
  onEmojiReaction?: (emoji: string) => void;
  reactions?: Array<{ id: string; emoji: string; sender: string; x: number; y: number }>;
}

export const ThreeLudoBoard: React.FC<ThreeLudoBoardProps> = ({
  gameState,
  onTokenClick,
  isRolling,
  currentDice,
  onEmojiReaction,
  reactions = [],
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const tokensGroupRef = useRef<THREE.Group>(new THREE.Group());
  const diceMeshRef = useRef<THREE.Mesh | null>(null);

  const activePlayer = gameState.players[gameState.currentTurnIndex];

  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050811);
    scene.fog = new THREE.FogExp2(0x050811, 0.02);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 14, 12);
    camera.lookAt(0, 0, 0);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // OrbitControls for true 3D rotation, zoom, and pan
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.05; // Don't go below board
    controls.minDistance = 6;
    controls.maxDistance = 25;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
    dirLight.position.set(12, 22, 14);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    const pointLight = new THREE.PointLight(0xf59e0b, 2, 40);
    pointLight.position.set(0, 8, 0);
    scene.add(pointLight);

    // 3D Ludo Board Base (Extruded glossy dark board with bevel)
    const boardShape = new THREE.Shape();
    const size = 11;
    const x = -size / 2;
    const y = -size / 2;
    boardShape.moveTo(x, y);
    boardShape.lineTo(x + size, y);
    boardShape.lineTo(x + size, y + size);
    boardShape.lineTo(x, y + size);
    boardShape.closePath();

    const extrudeSettings = {
      depth: 0.5,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.1,
      bevelThickness: 0.1,
    };

    const boardGeo = new THREE.ExtrudeGeometry(boardShape, extrudeSettings);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.85,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.rotation.x = Math.PI / 2;
    boardMesh.position.y = -0.5;
    boardMesh.receiveShadow = true;
    scene.add(boardMesh);

    // Board Surface grid / colored quadrants
    const surfaceGeo = new THREE.PlaneGeometry(10, 10);
    const surfaceMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
    });
    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    surfaceMesh.rotation.x = -Math.PI / 2;
    surfaceMesh.position.y = 0.01;
    surfaceMesh.receiveShadow = true;
    scene.add(surfaceMesh);

    // 4 Colored Yard Zones
    const yardGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const redYard = new THREE.Mesh(yardGeo, new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.4 }));
    redYard.rotation.x = -Math.PI / 2;
    redYard.position.set(-3.1, 0.03, -3.1);
    scene.add(redYard);

    const greenYard = new THREE.Mesh(yardGeo, new THREE.MeshBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.4 }));
    greenYard.rotation.x = -Math.PI / 2;
    greenYard.position.set(3.1, 0.03, -3.1);
    scene.add(greenYard);

    const yellowYard = new THREE.Mesh(yardGeo, new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.4 }));
    yellowYard.rotation.x = -Math.PI / 2;
    yellowYard.position.set(3.1, 0.03, 3.1);
    scene.add(yellowYard);

    const blueYard = new THREE.Mesh(yardGeo, new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.4 }));
    blueYard.rotation.x = -Math.PI / 2;
    blueYard.position.set(-3.1, 0.03, 3.1);
    scene.add(blueYard);

    // Tokens Group
    scene.add(tokensGroupRef.current);

    // 3D Dice Cube
    const diceGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    const diceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.1, metalness: 0.1 });
    const diceMesh = new THREE.Mesh(diceGeo, diceMat);
    diceMesh.position.set(0, 1.2, 5.5);
    diceMesh.castShadow = true;
    scene.add(diceMesh);
    diceMeshRef.current = diceMesh;

    // Raycaster for clicking 3D tokens
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerDown = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(tokensGroupRef.current.children);

      if (intersects.length > 0) {
        const hit = intersects[0].object;
        if (hit.userData && hit.userData.isLegal && hit.userData.playerId === activePlayer?.id) {
          onTokenClick(hit.userData.tokenId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // Animation Loop
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      controls.update();

      if (diceMeshRef.current) {
        if (isRolling) {
          diceMeshRef.current.rotation.x += 0.25;
          diceMeshRef.current.rotation.y += 0.3;
          diceMeshRef.current.rotation.z += 0.2;
        } else {
          diceMeshRef.current.rotation.x = THREE.MathUtils.lerp(diceMeshRef.current.rotation.x, 0.2, 0.1);
          diceMeshRef.current.rotation.y = THREE.MathUtils.lerp(diceMeshRef.current.rotation.y, 0.785, 0.1);
          diceMeshRef.current.rotation.z = THREE.MathUtils.lerp(diceMeshRef.current.rotation.z, 0, 0.1);
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      cancelAnimationFrame(animationFrameId);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update 3D Tokens on state change
  useEffect(() => {
    const group = tokensGroupRef.current;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const colorMap: Record<PlayerColor, number> = {
      red: 0xdc2626,
      green: 0x16a34a,
      yellow: 0xeab308,
      blue: 0x2563eb,
    };

    gameState.players.forEach((player) => {
      const hexColor = colorMap[player.color];
      player.tokens.forEach((token) => {
        const coord = getTokenGridCoord(player.color, token.id, token.steps);
        const x = (coord.col - 7) * 0.66;
        const z = (coord.row - 7) * 0.66;

        // 3D Cylinder / Pawn shape
        const tokenGeo = new THREE.CylinderGeometry(0.3, 0.35, 0.28, 32);
        const isLegal = gameState.legalMoves.some(
          (m) => m.tokenId === token.id && player.id === activePlayer?.id
        );

        const tokenMat = new THREE.MeshStandardMaterial({
          color: hexColor,
          metalness: 0.5,
          roughness: 0.15,
          emissive: isLegal ? 0xf59e0b : 0x000000,
          emissiveIntensity: isLegal ? 0.8 : 0,
        });

        const tokenMesh = new THREE.Mesh(tokenGeo, tokenMat);
        tokenMesh.position.set(x, 0.2, z);
        tokenMesh.castShadow = true;
        tokenMesh.receiveShadow = true;
        tokenMesh.userData = { tokenId: token.id, color: player.color, isLegal, playerId: player.id };

        group.add(tokenMesh);
      });
    });
  }, [gameState, activePlayer]);

  return (
    <div className="relative w-full h-[580px] sm:h-[680px] rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex items-center justify-center">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-md border border-slate-800 px-4 py-2 rounded-2xl text-xs font-mono text-slate-300 pointer-events-none shadow-lg flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" /> Fully Interactive 3D WebGL Board (Drag to Rotate)
      </div>

      {/* Floating Reaction Emojis Overlay */}
      <div className="absolute bottom-6 left-6 flex items-center gap-2 bg-slate-900/80 backdrop-blur-xl border border-slate-800 p-2 rounded-2xl shadow-xl z-20">
        {['🔥', '👏', '😂', '👑', '🎯', '🚀'].map((emoji) => (
          <button
            key={emoji}
            onClick={() => onEmojiReaction?.(emoji)}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-lg flex items-center justify-center transition-transform hover:scale-125 cursor-pointer shadow-md"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Animated Floating Reactions */}
      {reactions.map((r) => (
        <div
          key={r.id}
          className="absolute z-30 text-3xl animate-bounce pointer-events-none transition-all duration-1000"
          style={{ bottom: '120px', left: `${30 + Math.random() * 40}%` }}
        >
          {r.emoji}
        </div>
      ))}
    </div>
  );
};
