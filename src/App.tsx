import React, { useState, useCallback, useEffect, useRef } from "react";

// Types
interface Place {
  id: string;
  name: string;
  x: number;
  y: number;
}

interface Transition {
  id: string;
  name: string;
  x: number;
  y: number;
  inputs: string[];
  outputs: string[];
}

interface Marking {
  [placeId: string]: number;
}

interface LogEntry {
  timestamp: number;
  transition: string;
  message: string;
}

// Simple LCG for deterministic random
class SimpleRandom {
  private seed: number;

  constructor(seed: number = Date.now()) {
    this.seed = seed;
  }

  next(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 0x100000000;
    return this.seed / 0x100000000;
  }
}

// Données du système de restaurant fast-food
const PLACES: Place[] = [
  { id: "P1", name: "Clients en attente", x: 100, y: 200 },
  { id: "P2", name: "Caissier libre", x: 300, y: 150 },
  { id: "P3", name: "Prise de commande", x: 450, y: 150 },
  { id: "P4", name: "Commandes à préparer", x: 600, y: 200 },
  { id: "P5", name: "Cuisinier libre", x: 600, y: 350 },
  { id: "P6", name: "Préparation en cours", x: 750, y: 275 },
  { id: "P7", name: "Plats prêts", x: 900, y: 200 },
  { id: "P8", name: "Serveur libre", x: 900, y: 350 },
  { id: "P9", name: "Service en cours", x: 1050, y: 275 },
  { id: "P10", name: "Clients servis", x: 1200, y: 200 },
  { id: "P11", name: "Tables libres", x: 1200, y: 350 },
];

const TRANSITIONS: Transition[] = [
  {
    id: "T1",
    name: "Arrivée client",
    x: 50,
    y: 195,
    inputs: [],
    outputs: ["P1"],
  },
  {
    id: "T2",
    name: "Début commande",
    x: 200,
    y: 175,
    inputs: ["P1", "P2"],
    outputs: ["P3"],
  },
  {
    id: "T3",
    name: "Fin commande",
    x: 525,
    y: 175,
    inputs: ["P3"],
    outputs: ["P4", "P2"],
  },
  {
    id: "T4",
    name: "Début cuisson",
    x: 675,
    y: 275,
    inputs: ["P4", "P5"],
    outputs: ["P6"],
  },
  {
    id: "T5",
    name: "Fin cuisson",
    x: 825,
    y: 238,
    inputs: ["P6"],
    outputs: ["P7", "P5"],
  },
  {
    id: "T6",
    name: "Début service",
    x: 975,
    y: 275,
    inputs: ["P7", "P8", "P11"],
    outputs: ["P9"],
  },
  {
    id: "T7",
    name: "Fin service",
    x: 1125,
    y: 238,
    inputs: ["P9"],
    outputs: ["P10", "P8", "P11"],
  },
];

const INITIAL_MARKING: Marking = {
  P1: 3, // 3 clients en attente
  P2: 2, // 2 caissiers libres
  P3: 0, // Pas de commande en cours
  P4: 0, // Pas de commandes à préparer
  P5: 1, // 1 cuisinier libre
  P6: 0, // Pas de préparation en cours
  P7: 0, // Pas de plats prêts
  P8: 2, // 2 serveurs libres
  P9: 0, // Pas de service en cours
  P10: 0, // Pas de clients servis
  P11: 5, // 5 tables libres
};

export default function App() {
  const [marking, setMarking] = useState<Marking>(INITIAL_MARKING);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1500);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [focusedTransition, setFocusedTransition] = useState<string | null>(
    null
  );

  const randomRef = useRef(new SimpleRandom());
  const intervalRef = useRef<number | null>(null);

  // Vérifier si une transition est activée
  const isEnabled = useCallback(
    (marking: Marking, transition: Transition): boolean => {
      return transition.inputs.every((placeId) => marking[placeId] >= 1);
    },
    []
  );

  // Tirer une transition
  const fire = useCallback(
    (marking: Marking, transition: Transition): Marking => {
      const newMarking = { ...marking };

      // Consommer les jetons d'entrée
      transition.inputs.forEach((placeId) => {
        newMarking[placeId] -= 1;
      });

      // Produire les jetons de sortie
      transition.outputs.forEach((placeId) => {
        newMarking[placeId] += 1;
      });

      return newMarking;
    },
    []
  );

  // Ajouter une entrée au journal
  const addLog = useCallback((transition: string, message: string) => {
    setLog((prev) =>
      [
        ...prev,
        {
          timestamp: Date.now(),
          transition,
          message,
        },
      ].slice(-15)
    );
  }, []);

  // Tirer une transition manuellement
  const fireTransition = useCallback(
    (transitionId: string) => {
      const transition = TRANSITIONS.find((t) => t.id === transitionId);
      if (!transition) return;

      setMarking((currentMarking) => {
        if (!isEnabled(currentMarking, transition)) return currentMarking;

        const newMarking = fire(currentMarking, transition);
        addLog(transitionId, `${transition.name}`);
        return newMarking;
      });
    },
    [isEnabled, fire, addLog]
  );

  // Exécution automatique
  const stepAuto = useCallback(() => {
    setMarking((currentMarking) => {
      const enabledTransitions = TRANSITIONS.filter((t) =>
        isEnabled(currentMarking, t)
      );

      if (enabledTransitions.length === 0) return currentMarking;

      // Priorité : T1 (arrivée clients) a 30% de chance si activée
      const arrivalTransition = enabledTransitions.find((t) => t.id === "T1");
      if (arrivalTransition && randomRef.current.next() < 0.3) {
        const newMarking = fire(currentMarking, arrivalTransition);
        addLog("T1", "Nouveau client arrive");
        return newMarking;
      }

      // Sinon, choisir une autre transition au hasard
      const otherTransitions = enabledTransitions.filter((t) => t.id !== "T1");
      if (otherTransitions.length > 0) {
        const randomIndex = Math.floor(
          randomRef.current.next() * otherTransitions.length
        );
        const transition = otherTransitions[randomIndex];
        const newMarking = fire(currentMarking, transition);
        addLog(transition.id, transition.name);
        return newMarking;
      }

      return currentMarking;
    });
  }, [isEnabled, fire, addLog]);

  // Gestion de l'exécution automatique
  useEffect(() => {
    if (running) {
      intervalRef.current = window.setInterval(stepAuto, speed);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [running, speed, stepAuto]);

  // Reset du marquage
  const reset = useCallback(() => {
    setMarking(INITIAL_MARKING);
    setRunning(false);
    setLog([]);
    addLog("SYSTEM", "Restaurant réinitialisé");
  }, [addLog]);

  // Gestion du clavier
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && focusedTransition) {
        fireTransition(focusedTransition);
      }
    },
    [focusedTransition, fireTransition]
  );

  // Obtenir les transitions activées
  const enabledTransitions = TRANSITIONS.filter((t) => isEnabled(marking, t));
  const enabledSet = new Set(enabledTransitions.map((t) => t.id));

  // Fonction pour dessiner les jetons
  const renderTokens = (placeX: number, placeY: number, tokenCount: number) => {
    const tokens = [];

    if (tokenCount === 0) return null;

    if (tokenCount === 1) {
      tokens.push(
        <circle key={0} cx={placeX} cy={placeY} r="4" fill="#2c3e50" />
      );
    } else if (tokenCount <= 6) {
      const radius = 15;
      const angleStep = (2 * Math.PI) / tokenCount;

      for (let i = 0; i < tokenCount; i++) {
        const angle = i * angleStep - Math.PI / 2;
        const x = placeX + radius * Math.cos(angle);
        const y = placeY + radius * Math.sin(angle);

        tokens.push(<circle key={i} cx={x} cy={y} r="3" fill="#2c3e50" />);
      }
    } else {
      // Pour plus de 6 jetons, 6 points + nombre au centre
      const radius = 15;
      const displayTokens = 6;
      const angleStep = (2 * Math.PI) / displayTokens;

      for (let i = 0; i < displayTokens; i++) {
        const angle = i * angleStep - Math.PI / 2;
        const x = placeX + radius * Math.cos(angle);
        const y = placeY + radius * Math.sin(angle);

        tokens.push(<circle key={i} cx={x} cy={y} r="2.5" fill="#2c3e50" />);
      }

      tokens.push(
        <text
          key="number"
          x={placeX}
          y={placeY + 4}
          textAnchor="middle"
          fontSize="12"
          fontWeight="bold"
          fill="#e74c3c"
        >
          {tokenCount}
        </text>
      );
    }

    return tokens;
  };

  return (
    <div
      style={{
        fontFamily: "Arial, sans-serif",
        padding: "20px",
        backgroundColor: "#ecf0f1",
      }}
    >
      <h1
        style={{ textAlign: "center", color: "#2c3e50", marginBottom: "10px" }}
      >
        🍔 Simulateur Restaurant Fast-Food
      </h1>
      <p
        style={{
          textAlign: "center",
          color: "#7f8c8d",
          marginBottom: "20px",
          fontStyle: "italic",
        }}
      >
        Modélisation du flux clients : commande → cuisson → service
      </p>

      {/* Panneau de contrôle */}
      <div
        style={{
          backgroundColor: "white",
          padding: "15px",
          borderRadius: "10px",
          marginBottom: "20px",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
          border: "2px solid #bdc3c7",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "20px",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={reset}
            style={{
              padding: "10px 20px",
              backgroundColor: "#e74c3c",
              color: "white",
              border: "none",
              borderRadius: "25px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "14px",
            }}
          >
            🔄 Reset
          </button>

          <button
            onClick={() => setRunning(!running)}
            style={{
              padding: "10px 20px",
              backgroundColor: running ? "#f39c12" : "#27ae60",
              color: "white",
              border: "none",
              borderRadius: "25px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "14px",
            }}
          >
            {running ? "⏸️ Pause" : "▶️ Démarrer"}
          </button>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              color: "#2c3e50",
              fontWeight: "bold",
            }}
          >
            ⏱️ Vitesse :
            <input
              type="range"
              min="500"
              max="3000"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              style={{ width: "120px" }}
            />
            <span style={{ minWidth: "60px" }}>{speed}ms</span>
          </label>

          <div style={{ color: "#2c3e50", fontSize: "14px" }}>
            <strong>État :</strong> {running ? "🟢 En marche" : "🔴 Arrêté"}
          </div>
        </div>
      </div>

      {/* SVG du réseau de Petri */}
      <div
        style={{
          backgroundColor: "white",
          borderRadius: "10px",
          padding: "20px",
          marginBottom: "20px",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
          border: "2px solid #bdc3c7",
        }}
      >
        <svg
          width="1300"
          height="450"
          viewBox="0 0 1300 450"
          style={{ border: "1px solid #ddd", borderRadius: "5px" }}
          onKeyDown={handleKeyDown}
          tabIndex={0}
        >
          <defs>
            <marker
              id="arrowhead"
              markerWidth="10"
              markerHeight="7"
              refX="9"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="#34495e" />
            </marker>
          </defs>

          {/* Arcs */}
          {TRANSITIONS.map((transition) => (
            <g key={transition.id}>
              {/* Arcs d'entrée */}
              {transition.inputs.map((inputId) => {
                const place = PLACES.find((p) => p.id === inputId)!;
                return (
                  <line
                    key={`${inputId}-${transition.id}`}
                    x1={place.x + 25}
                    y1={place.y}
                    x2={transition.x}
                    y2={transition.y + 8}
                    stroke="#34495e"
                    strokeWidth="2"
                    markerEnd="url(#arrowhead)"
                  />
                );
              })}
              {/* Arcs de sortie */}
              {transition.outputs.map((outputId) => {
                const place = PLACES.find((p) => p.id === outputId)!;
                return (
                  <line
                    key={`${transition.id}-${outputId}`}
                    x1={transition.x + 25}
                    y1={transition.y + 8}
                    x2={place.x - 25}
                    y2={place.y}
                    stroke="#34495e"
                    strokeWidth="2"
                    markerEnd="url(#arrowhead)"
                  />
                );
              })}
            </g>
          ))}

          {/* Places */}
          {PLACES.map((place) => (
            <g key={place.id}>
              <circle
                cx={place.x}
                cy={place.y}
                r="30"
                fill="#ecf0f1"
                stroke="#2c3e50"
                strokeWidth="3"
              />
              <text
                x={place.x}
                y={place.y - 45}
                textAnchor="middle"
                fontSize="14"
                fontWeight="bold"
                fill="#2c3e50"
              >
                {place.id}
              </text>
              <text
                x={place.x}
                y={place.y + 55}
                textAnchor="middle"
                fontSize="11"
                fill="#7f8c8d"
                style={{ maxWidth: "120px" }}
              >
                {place.name}
              </text>

              {/* Jetons */}
              {renderTokens(place.x, place.y, marking[place.id])}
            </g>
          ))}

          {/* Transitions */}
          {TRANSITIONS.map((transition) => {
            const enabled = enabledSet.has(transition.id);
            const focused = focusedTransition === transition.id;

            return (
              <g key={transition.id}>
                <rect
                  x={transition.x}
                  y={transition.y}
                  width="25"
                  height="15"
                  fill={enabled ? "#3498db" : "#95a5a6"}
                  stroke={focused ? "#f39c12" : "#2c3e50"}
                  strokeWidth={focused ? "3" : "2"}
                  rx="3"
                  style={{
                    cursor: enabled ? "pointer" : "not-allowed",
                    filter: enabled
                      ? "drop-shadow(3px 3px 6px rgba(0,0,0,0.3))"
                      : "none",
                  }}
                  onClick={() => enabled && fireTransition(transition.id)}
                  onFocus={() => setFocusedTransition(transition.id)}
                  onBlur={() => setFocusedTransition(null)}
                  tabIndex={0}
                  role="button"
                  aria-label={`Transition ${transition.id}: ${transition.name}${
                    enabled ? " (activée)" : " (désactivée)"
                  }`}
                />
                <text
                  x={transition.x + 12.5}
                  y={transition.y - 5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="bold"
                  fill="#2c3e50"
                  pointerEvents="none"
                >
                  {transition.id}
                </text>
                <text
                  x={transition.x + 12.5}
                  y={transition.y + 30}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#7f8c8d"
                  pointerEvents="none"
                  style={{ fontWeight: enabled ? "bold" : "normal" }}
                >
                  {transition.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Statistiques en temps réel */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "15px",
          marginBottom: "20px",
        }}
      >
        <div
          style={{
            backgroundColor: "#3498db",
            color: "white",
            padding: "15px",
            borderRadius: "10px",
            textAlign: "center",
          }}
        >
          <h3 style={{ margin: "0 0 5px 0" }}>👥 Clients en attente</h3>
          <div style={{ fontSize: "24px", fontWeight: "bold" }}>
            {marking.P1}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "#27ae60",
            color: "white",
            padding: "15px",
            borderRadius: "10px",
            textAlign: "center",
          }}
        >
          <h3 style={{ margin: "0 0 5px 0" }}>✅ Clients servis</h3>
          <div style={{ fontSize: "24px", fontWeight: "bold" }}>
            {marking.P10}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "#e67e22",
            color: "white",
            padding: "15px",
            borderRadius: "10px",
            textAlign: "center",
          }}
        >
          <h3 style={{ margin: "0 0 5px 0" }}>🍳 En préparation</h3>
          <div style={{ fontSize: "24px", fontWeight: "bold" }}>
            {marking.P6}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "#9b59b6",
            color: "white",
            padding: "15px",
            borderRadius: "10px",
            textAlign: "center",
          }}
        >
          <h3 style={{ margin: "0 0 5px 0" }}>🪑 Tables libres</h3>
          <div style={{ fontSize: "24px", fontWeight: "bold" }}>
            {marking.P11}
          </div>
        </div>
      </div>

      {/* Journal d'événements */}
      <div
        style={{
          backgroundColor: "white",
          padding: "20px",
          borderRadius: "10px",
          maxHeight: "200px",
          overflowY: "auto",
          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
          border: "2px solid #bdc3c7",
        }}
      >
        <h3
          style={{
            margin: "0 0 15px 0",
            color: "#2c3e50",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          📋 Journal des événements
        </h3>
        <div style={{ fontSize: "13px", fontFamily: "monospace" }}>
          {log.length === 0 ? (
            <div
              style={{
                color: "#95a5a6",
                fontStyle: "italic",
                textAlign: "center",
                padding: "20px",
              }}
            >
              🏃‍♂️ En attente d'activité...
            </div>
          ) : (
            log
              .slice()
              .reverse()
              .map((entry, index) => (
                <div
                  key={index}
                  style={{
                    marginBottom: "8px",
                    padding: "8px",
                    backgroundColor: index === 0 ? "#e8f5e8" : "#f8f9fa",
                    borderRadius: "5px",
                    borderLeft: "4px solid #3498db",
                  }}
                >
                  <span style={{ color: "#7f8c8d", fontSize: "11px" }}>
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  {" - "}
                  <span style={{ color: "#3498db", fontWeight: "bold" }}>
                    {entry.transition}
                  </span>
                  {": "}
                  <span style={{ color: "#2c3e50" }}>{entry.message}</span>
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
