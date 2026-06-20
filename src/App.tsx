import React, { useState, useEffect, useMemo } from "react";
import { 
  School, 
  Printer, 
  Settings, 
  RotateCcw, 
  Save, 
  Sparkles, 
  Check, 
  X, 
  Plus, 
  Users, 
  Lock, 
  HelpCircle,
  Eye,
  AlertTriangle,
  Calendar
} from "lucide-react";

// --- Types ---
interface FixedSeat {
  studentName: string;
  row: number; // 1-indexed
  col: number; // 1-indexed
}

interface Student {
  name: string;
  gender: "남" | "여" | "";
  fixed?: boolean;
  fixedPair?: boolean;
}

// --- Helper Utilities ---
function shuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const randomIndex = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[randomIndex];
    arr[randomIndex] = temp;
  }
  return arr;
}

const getIndexFromRowCol = (row: number, col: number, colCount: number) => {
  return row * colCount + col;
};

const findStudentSeatIndex = (seats: (Student | null)[], studentName: string) => {
  return seats.findIndex((seat) => seat && seat.name === studentName);
};

const areSideBySide = (indexA: number, indexB: number, colCount: number) => {
  const rowA = Math.floor(indexA / colCount);
  const colA = indexA % colCount;
  const rowB = Math.floor(indexB / colCount);
  const colB = indexB % colCount;
  return rowA === rowB && Math.abs(colA - colB) === 1;
};

const areTooClose = (indexA: number, indexB: number, colCount: number) => {
  const rowA = Math.floor(indexA / colCount);
  const colA = indexA % colCount;
  const rowB = Math.floor(indexB / colCount);
  const colB = indexB % colCount;
  const rowDiff = Math.abs(rowA - rowB);
  const colDiff = Math.abs(colA - colB);
  return rowDiff <= 1 && colDiff <= 1;
};

const getDistanceViolations = (
  seats: (Student | null)[],
  distancePairs: [string, string][],
  colCount: number
) => {
  const violations: [string, string][] = [];
  distancePairs.forEach(([nameA, nameB]) => {
    const indexA = findStudentSeatIndex(seats, nameA);
    const indexB = findStudentSeatIndex(seats, nameB);
    if (indexA === -1 || indexB === -1) return;
    if (areTooClose(indexA, indexB, colCount)) {
      violations.push([nameA, nameB]);
    }
  });
  return violations;
};

const getEmptyPairSlots = (seats: (Student | null)[], rowCount: number, colCount: number) => {
  const slots: [number, number][] = [];
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < colCount - 1; c += 2) {
      const left = getIndexFromRowCol(r, c, colCount);
      const right = getIndexFromRowCol(r, c + 1, colCount);
      if (!seats[left] && !seats[right]) {
        slots.push([left, right]);
      }
    }
  }
  return slots;
};

const getRandomEmptyPairSlot = (seats: (Student | null)[], rowCount: number, colCount: number) => {
  const slots = getEmptyPairSlots(seats, rowCount, colCount);
  if (slots.length === 0) return null;
  const shuffled = shuffle(slots);
  return shuffled[0];
};

const findEmptySideSeat = (index: number, seats: (Student | null)[], rowCount: number, colCount: number) => {
  const row = Math.floor(index / colCount);
  const col = index % colCount;
  const candidates = [
    [row, col - 1],
    [row, col + 1]
  ];
  const validIndexes = candidates
    .filter(([r, c]) => r >= 0 && r < rowCount && c >= 0 && c < colCount)
    .map(([r, c]) => getIndexFromRowCol(r, c, colCount))
    .filter((candidateIndex) => !seats[candidateIndex]);

  if (validIndexes.length === 0) return -1;
  const shuffled = shuffle(validIndexes);
  return shuffled[0];
};

const placeFixedPairs = (
  fixedPairs: [string, string][],
  studentMap: Map<string, Student>,
  seats: (Student | null)[],
  rowCount: number,
  colCount: number,
  assignedNames: Set<string>,
  warnings: string[]
) => {
  const usedInPair = new Set<string>();

  fixedPairs.forEach(([nameA, nameB]) => {
    if (!studentMap.has(nameA) || !studentMap.has(nameB)) {
      warnings.push(`고정 짝꿍 "${nameA}, ${nameB}" 중 명단에 없는 학생이 있습니다.`);
      return;
    }
    if (usedInPair.has(nameA) || usedInPair.has(nameB)) {
      warnings.push(`고정 짝꿍 설정에서 "${nameA}" 또는 "${nameB}"이 중복되어 일부만 반영했습니다.`);
      return;
    }

    usedInPair.add(nameA);
    usedInPair.add(nameB);

    const indexA = findStudentSeatIndex(seats, nameA);
    const indexB = findStudentSeatIndex(seats, nameB);

    if (indexA !== -1 && indexB !== -1) {
      if (!areSideBySide(indexA, indexB, colCount)) {
        warnings.push(`"${nameA}"와 "${nameB}"은 각각 고정석이 있어 짝꿍으로 붙여 앉히지 못했습니다.`);
      }
      assignedNames.add(nameA);
      assignedNames.add(nameB);
      return;
    }

    if (indexA !== -1 && indexB === -1) {
      const nearSeat = findEmptySideSeat(indexA, seats, rowCount, colCount);
      if (nearSeat === -1) {
        warnings.push(`"${nameA}" 주변에 빈자리가 없어 "${nameB}"을 짝꿍으로 고정하지 못했습니다.`);
        return;
      }
      seats[nearSeat] = { ...studentMap.get(nameB)!, fixedPair: true };
      assignedNames.add(nameA);
      assignedNames.add(nameB);
      return;
    }

    if (indexA === -1 && indexB !== -1) {
      const nearSeat = findEmptySideSeat(indexB, seats, rowCount, colCount);
      if (nearSeat === -1) {
        warnings.push(`"${nameB}" 주변에 빈자리가 없어 "${nameA}"을 짝꿍으로 고정하지 못했습니다.`);
        return;
      }
      seats[nearSeat] = { ...studentMap.get(nameA)!, fixedPair: true };
      assignedNames.add(nameA);
      assignedNames.add(nameB);
      return;
    }

    const pairSlot = getRandomEmptyPairSlot(seats, rowCount, colCount);
    if (!pairSlot) {
      warnings.push(`빈 2인 좌석이 없어 "${nameA}, ${nameB}" 짝꿍 고정을 반영하지 못했습니다.`);
      return;
    }

    const pairStudents = shuffle([
      { ...studentMap.get(nameA)!, fixedPair: true },
      { ...studentMap.get(nameB)!, fixedPair: true }
    ]);

    seats[pairSlot[0]] = pairStudents[0];
    seats[pairSlot[1]] = pairStudents[1];

    assignedNames.add(nameA);
    assignedNames.add(nameB);
  });
};

const placeGenderPairs = (
  remainingStudents: Student[],
  seats: (Student | null)[],
  rowCount: number,
  colCount: number,
  assignedNames: Set<string>
) => {
  const boys = remainingStudents.filter((student) => student.gender === "남");
  const girls = remainingStudents.filter((student) => student.gender === "여");

  const shuffledBoys = shuffle(boys);
  const shuffledGirls = shuffle(girls);

  const pairSlots = getEmptyPairSlots(seats, rowCount, colCount);
  const shuffledSlots = shuffle(pairSlots);

  while (shuffledBoys.length > 0 && shuffledGirls.length > 0 && shuffledSlots.length > 0) {
    const slot = shuffledSlots.pop()!;
    const pair = shuffle([shuffledBoys.pop()!, shuffledGirls.pop()!]);

    seats[slot[0]] = pair[0];
    seats[slot[1]] = pair[1];

    assignedNames.add(pair[0].name);
    assignedNames.add(pair[1].name);
  }
};

const fillRemainingSeats = (
  students: Student[],
  seats: (Student | null)[],
  assignedNames: Set<string>
) => {
  const remaining = students.filter((student) => !assignedNames.has(student.name));
  const shuffledRemaining = shuffle(remaining);

  for (let i = 0; i < seats.length; i++) {
    if (!seats[i] && shuffledRemaining.length > 0) {
      const student = shuffledRemaining.pop()!;
      seats[i] = student;
      assignedNames.add(student.name);
    }
  }
};

// --- Main Component ---
export default function App() {
  // --- Native LocalStorage Fallback State Initialization ---
  const initialData = useMemo(() => {
    const defaultData = {
      classTitle: "",
      rowCount: 6,
      colCount: 6,
      studentInput: "",
      genderPairMode: true,
      subdivisionMode: true,
      examMode: false,
      fixedSeats: [] as FixedSeat[],
      fixedPairInput: "",
      distancePairInput: "",
      currentViewMode: "teacher" as "teacher" | "student",
      latestSeats: [] as (Student | null)[],
      latestRowCount: 0,
      latestColCount: 0,
      latestExamMode: false,
      hasGenerated: false
    };

    try {
      const rawData = localStorage.getItem("randomSeatManagerData");
      if (rawData) {
        const data = JSON.parse(rawData);
        return {
          classTitle: data.classTitle ?? "",
          rowCount: Number(data.rowCount ?? 6),
          colCount: Number(data.colCount ?? 6),
          studentInput: data.studentInput ?? "",
          genderPairMode: data.genderPairMode !== false,
          subdivisionMode: data.subdivisionMode !== false,
          examMode: data.examMode === true,
          fixedSeats: (data.fixedSeats ?? []) as FixedSeat[],
          fixedPairInput: data.fixedPairInput ?? "",
          distancePairInput: data.distancePairInput ?? "",
          currentViewMode: (data.currentViewMode ?? "teacher") as "teacher" | "student",
          latestSeats: (data.latestSeats ?? []) as (Student | null)[],
          latestRowCount: Number(data.latestRowCount ?? 0),
          latestColCount: Number(data.latestColCount ?? 0),
          latestExamMode: data.latestExamMode === true,
          hasGenerated: Array.isArray(data.latestSeats) && data.latestSeats.length > 0
        };
      }
    } catch (error) {
      console.warn("localStorage loads are blocked inside sandbox layout. Falling back to active component state.", error);
    }
    return defaultData;
  }, []);

  // --- React State declarations ---
  const [classTitle, setClassTitle] = useState(initialData.classTitle);
  const [rowCount, setRowCount] = useState(initialData.rowCount);
  const [colCount, setColCount] = useState(initialData.colCount);
  const [studentInput, setStudentInput] = useState(initialData.studentInput);
  const [genderPairMode, setGenderPairMode] = useState(initialData.genderPairMode);
  const [subdivisionMode, setSubdivisionMode] = useState(initialData.subdivisionMode);
  const [examMode, setExamMode] = useState(initialData.examMode);
  const [fixedSeats, setFixedSeats] = useState<FixedSeat[]>(initialData.fixedSeats);
  const [fixedPairInput, setFixedPairInput] = useState(initialData.fixedPairInput);
  const [distancePairInput, setDistancePairInput] = useState(initialData.distancePairInput);
  const [currentViewMode, setCurrentViewMode] = useState<"teacher" | "student">(initialData.currentViewMode);
  
  const [latestSeats, setLatestSeats] = useState<(Student | null)[]>(initialData.latestSeats);
  const [latestRowCount, setLatestRowCount] = useState(initialData.latestRowCount);
  const [latestColCount, setLatestColCount] = useState(initialData.latestColCount);
  const [latestExamMode, setLatestExamMode] = useState(initialData.latestExamMode);
  const [hasGenerated, setHasGenerated] = useState(initialData.hasGenerated);
  const [warnings, setWarnings] = useState<string[]>([]);

  // UI state
  const [isSecretOpen, setIsSecretOpen] = useState(false);
  const [fixedStudent, setFixedStudent] = useState("");
  const [fixedRow, setFixedRow] = useState<number | "">("");
  const [fixedCol, setFixedCol] = useState<number | "">("");

  // Custom polished Modal/Notification State
  const [dialog, setDialog] = useState<{
    type: "alert" | "confirm";
    message: string;
    onConfirm?: () => void;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // --- Effects ---
  // Sync body dataset view state with CSS selector
  useEffect(() => {
    document.body.dataset.view = currentViewMode;
  }, [currentViewMode]);

  // Autosave to storage
  useEffect(() => {
    try {
      const data = {
        classTitle,
        rowCount,
        colCount,
        studentInput,
        genderPairMode,
        subdivisionMode,
        examMode,
        fixedSeats,
        fixedPairInput,
        distancePairInput,
        currentViewMode,
        latestSeats,
        latestRowCount,
        latestColCount,
        latestExamMode
      };
      localStorage.setItem("randomSeatManagerData", JSON.stringify(data));
    } catch {
      // Catch silently on iframe errors
    }
  }, [
    classTitle,
    rowCount,
    colCount,
    studentInput,
    genderPairMode,
    subdivisionMode,
    examMode,
    fixedSeats,
    fixedPairInput,
    distancePairInput,
    currentViewMode,
    latestSeats,
    latestRowCount,
    latestColCount,
    latestExamMode
  ]);

  // Show a mini fading toast notification
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // --- Normalizing Gender Function ---
  const normalizeGender = (rawGender: string): "남" | "여" | "" => {
    const text = String(rawGender || "").trim().toLowerCase();
    if (["남", "남자", "m", "male", "boy", "남학생"].includes(text)) {
      return "남";
    }
    if (["여", "여자", "f", "female", "girl", "여학생"].includes(text)) {
      return "여";
    }
    return "";
  };

  // --- Parse Students list ---
  const parsedStudents = useMemo<Student[]>(() => {
    const lines = studentInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const students: Student[] = [];
    const usedNames = new Set<string>();

    lines.forEach((line) => {
      let name = "";
      let gender: "남" | "여" | "" = "";

      if (line.includes(",")) {
        const parts = line.split(",").map((part) => part.trim());
        name = parts[0];
        gender = normalizeGender(parts[1]);
      } else if (line.includes("\t")) {
        const parts = line.split("\t").map((part) => part.trim());
        name = parts[0];
        gender = normalizeGender(parts[1]);
      } else {
        const parts = line.split(/\s+/);
        name = parts[0];
        gender = normalizeGender(parts[1]);
      }

      if (!name || usedNames.has(name)) return;
      usedNames.add(name);
      students.push({ name, gender });
    });

    return students;
  }, [studentInput]);

  // --- Tag list derived distance names ---
  const latestDistanceNames = useMemo<Set<string>>(() => {
    const lines = distancePairInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const names = new Set<string>();
    lines.forEach((line) => {
      let parts: string[] = [];
      if (line.includes(",")) {
        parts = line.split(",");
      } else if (line.includes("-")) {
        parts = line.split("-");
      } else {
        parts = line.split(/\s+/);
      }
      parts.forEach((p) => {
        const t = p.trim();
        if (t) names.add(t);
      });
    });
    return names;
  }, [distancePairInput]);

  // --- Handlers ---
  const addFixedSeat = () => {
    if (!fixedStudent) {
      setDialog({ type: "alert", message: "고정할 학생을 먼저 선택해 주세요." });
      return;
    }
    if (fixedRow === "" || fixedCol === "" || fixedRow < 1 || fixedCol < 1) {
      setDialog({ type: "alert", message: "줄과 칸은 1 이상의 자연수여야 합니다." });
      return;
    }
    if (fixedRow > rowCount || fixedCol > colCount) {
      setDialog({
        type: "alert",
        message: `현재 설정은 ${rowCount}줄 ${colCount}칸입니다. 그 범위 안에서 지정해 주세요.`
      });
      return;
    }

    // Filter out existing fixed seats for this student or this coordinate
    let list = fixedSeats.filter((item) => item.studentName !== fixedStudent);
    list = list.filter((item) => !(item.row === fixedRow && item.col === fixedCol));
    list.push({ studentName: fixedStudent, row: Number(fixedRow), col: Number(fixedCol) });

    setFixedSeats(list);
    setFixedRow("");
    setFixedCol("");
    triggerToast(`"${fixedStudent}" 학생의 자리를 ${fixedRow}줄 ${fixedCol}칸으로 고정했습니다.`);
  };

  const removeFixedSeat = (index: number) => {
    const item = fixedSeats[index];
    setFixedSeats(fixedSeats.filter((_, idx) => idx !== index));
    triggerToast(`"${item.studentName}" 고정 설정을 제거했습니다.`);
  };

  const loadExample = () => {
    setStudentInput(
`김하늘,여
박도윤,남
이서연,여
최민준,남
정다은,여
오지호,남
한유진,여
문시우,남
강민서,여
서준호,남
윤아린,여
임도현,남
배수아,여
홍건우,남
차예린,여
신태오,남
노지민,여
유찬,남
백서현,여
장우진,남
이지안,여
권민재,남
송채원,여
황준서,남
안소율,여
전하준,남
김나은,여
박은우,남
최서아,여
이현준,남`
    );
    setFixedPairInput("김하늘, 박도윤");
    setDistancePairInput("정다은, 오지호\n한유진, 문시우");
    setRowCount(6);
    setColCount(6);
    triggerToast("데모용 예시 데이터와 규칙을 불러왔습니다!");
  };

  const clearAllData = () => {
    setDialog({
      type: "confirm",
      message: "정말로 모든 학생 명단 데이터와 자리고정 설정을 초기화하시겠습니까?",
      onConfirm: () => {
        setClassTitle("");
        setRowCount(6);
        setColCount(6);
        setStudentInput("");
        setFixedPairInput("");
        setDistancePairInput("");
        setGenderPairMode(true);
        setSubdivisionMode(true);
        setExamMode(false);
        setFixedSeats([]);
        setLatestSeats([]);
        setLatestRowCount(0);
        setLatestColCount(0);
        setLatestExamMode(false);
        setWarnings([]);
        setHasGenerated(false);
        setIsSecretOpen(false);
        setFixedStudent("");
        setFixedRow("");
        setFixedCol("");
        triggerToast("모든 데이터가 깔끔하게 초기화되었습니다.");
      }
    });
  };

  const parseNameLine = (line: string): string[] => {
    let parts: string[] = [];
    if (line.includes(",")) {
      parts = line.split(",");
    } else if (line.includes("-")) {
      parts = line.split("-");
    } else {
      parts = line.split(/\s+/);
    }
    return parts.map((part) => part.trim()).filter(Boolean);
  };

  const parseFixedPairs = (): [string, string][] => {
    const lines = fixedPairInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const pairs: [string, string][] = [];
    lines.forEach((line) => {
      const parts = parseNameLine(line);
      if (parts.length >= 2 && parts[0] !== parts[1]) {
        pairs.push([parts[0], parts[1]]);
      }
    });
    return pairs;
  };

  const parseDistancePairs = (): [string, string][] => {
    const lines = distancePairInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const pairs: [string, string][] = [];
    const pairKeys = new Set<string>();

    lines.forEach((line) => {
      const names = parseNameLine(line);
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          if (names[i] === names[j]) continue;
          const key = [names[i], names[j]].sort().join("||");
          if (!pairKeys.has(key)) {
            pairKeys.add(key);
            pairs.push([names[i], names[j]]);
          }
        }
      }
    });

    return pairs;
  };

  // --- Seat Assignment Core Engine with 500 max trials ---
  const handleGenerate = () => {
    if (parsedStudents.length === 0) {
      setDialog({ type: "alert", message: "학생 명단을 먼저 입력해 주세요." });
      return;
    }

    const maxSeats = rowCount * colCount;
    if (parsedStudents.length > maxSeats) {
      setDialog({
        type: "alert",
        message: `학생 수(${parsedStudents.length}명)가 전체 좌석 수(${maxSeats}개)보다 많습니다. 줄 수나 칸 수를 늘려 주세요.`
      });
      return;
    }

    const distancePairs = parseDistancePairs();
    let bestSeats: (Student | null)[] = [];
    let bestWarnings: string[] = [];
    let bestViolationCount = Infinity;

    // Simulation trials
    for (let trial = 0; trial < 500; trial++) {
      const { seats, warnings: trialWarnings } = makeArrangement();
      const violations = getDistanceViolations(seats, distancePairs, colCount);

      if (violations.length < bestViolationCount) {
        bestSeats = seats;
        bestWarnings = trialWarnings;
        bestViolationCount = violations.length;
      }

      if (violations.length === 0) {
        break; // Found immediate perfect solution!
      }
    }

    const distanceViolations = getDistanceViolations(bestSeats, distancePairs, colCount);
    const finalWarnings = [...bestWarnings];

    distanceViolations.forEach(([nameA, nameB]) => {
      finalWarnings.push(
        `거리두기 설정 알림: "${nameA}" 학생과 "${nameB}" 학생이 가까운 주변 자리에 배치되었습니다. (좌석 부족 등 규칙 병목으로 완벽하게 격리하지 못함)`
      );
    });

    setLatestSeats(bestSeats);
    setLatestRowCount(rowCount);
    setLatestColCount(colCount);
    setLatestExamMode(examMode);
    setWarnings(finalWarnings);
    setHasGenerated(true);

    triggerToast("새로운 자리 배치가 무작위 완료되었습니다!");
  };

  const makeArrangement = (): { seats: (Student | null)[]; warnings: string[] } => {
    const seatCount = rowCount * colCount;
    const seats: (Student | null)[] = Array(seatCount).fill(null);
    const assignedNames = new Set<string>();
    const warnings: string[] = [];

    const studentMap = new Map<string, Student>();
    parsedStudents.forEach((st) => studentMap.set(st.name, st));

    // Calculate empty seats count
    const studentCount = parsedStudents.length;
    const emptyCount = seatCount - studentCount;

    // Identify which indices are fixed
    const fixedIndices = new Set<number>();
    fixedSeats.forEach((item) => {
      if (studentMap.has(item.studentName)) {
        if (item.row >= 1 && item.row <= rowCount && item.col >= 1 && item.col <= colCount) {
          const flatIndex = getIndexFromRowCol(item.row - 1, item.col - 1, colCount);
          fixedIndices.add(flatIndex);
        }
      }
    });

    // Determine secure empty indices to hold at the back of the class
    const emptyIndices = new Set<number>();
    if (emptyCount > 0) {
      const candidates: number[] = [];
      for (let i = seatCount - emptyCount; i < seatCount; i++) {
        candidates.push(i);
      }

      const finalEmptyList: number[] = [];
      const fixedCandidates = candidates.filter(idx => fixedIndices.has(idx));
      const nonFixedCandidates = candidates.filter(idx => !fixedIndices.has(idx));

      nonFixedCandidates.forEach(idx => finalEmptyList.push(idx));

      let frontActiveIdx = (seatCount - emptyCount) - 1;
      fixedCandidates.forEach(() => {
        while (frontActiveIdx >= 0) {
          if (!fixedIndices.has(frontActiveIdx) && !finalEmptyList.includes(frontActiveIdx)) {
            finalEmptyList.push(frontActiveIdx);
            frontActiveIdx--;
            break;
          }
          frontActiveIdx--;
        }
      });

      finalEmptyList.forEach(idx => {
        emptyIndices.add(idx);
      });
    }

    // Pre-fill empty slots with placeholders so generators ignore them
    emptyIndices.forEach((empIdx) => {
      seats[empIdx] = { name: "__EMPTY__", gender: "" };
    });

    // 1. Process explicit fixed seat selections
    fixedSeats.forEach((item) => {
      if (!studentMap.has(item.studentName)) {
        warnings.push(`자리고정 안내: "${item.studentName}" 학생은 현재 좌측 입력 명단에 존재하지 않습니다.`);
        return;
      }
      if (item.row < 1 || item.row > rowCount || item.col < 1 || item.col > colCount) {
        warnings.push(`자리고정 오류: "${item.studentName}"의 고정 좌표(${item.row}줄, ${item.col}칸)가 현재 바둑판 범위를 완전히 벗어났습니다.`);
        return;
      }

      const flatIndex = getIndexFromRowCol(item.row - 1, item.col - 1, colCount);
      if (seats[flatIndex] && seats[flatIndex]?.name !== "__EMPTY__") {
        warnings.push(`자리고정 충돌: ${item.row}줄 ${item.col}칸에 중복 배치 충돌이 감지되었습니다.`);
        return;
      }

      seats[flatIndex] = { ...studentMap.get(item.studentName)!, fixed: true };
      assignedNames.add(item.studentName);
    });

    // 2. Process fixed adjacent pairs setting
    if (!examMode) {
      placeFixedPairs(
        parseFixedPairs(),
        studentMap,
        seats,
        rowCount,
        colCount,
        assignedNames,
        warnings
      );
    } else {
      const explicitPairs = parseFixedPairs();
      if (explicitPairs.length > 0) {
        warnings.push(`자리가 단독 지정되는 시험 대형이므로 고정 짝꿍(${explicitPairs.map(p => `${p[0]}-${p[1]}`).join(", ")}) 규칙은 반영하지 못했습니다.`);
      }
    }

    // Filter remaining students
    const remaining = parsedStudents.filter((st) => !assignedNames.has(st.name));
    const shuffledRemaining = shuffle<Student>(remaining);

    // 3. Process optional male-female alternating/pairing mode
    if (!examMode && genderPairMode) {
      placeGenderPairs(
        shuffledRemaining,
        seats,
        rowCount,
        colCount,
        assignedNames
      );
    }

    // 4. Fill all remaining unoccupied slots randomly
    fillRemainingSeats(parsedStudents, seats, assignedNames);

    // Convert temporary empty placeholders back to null for rendering
    for (let i = 0; i < seats.length; i++) {
      if (seats[i] && seats[i]?.name === "__EMPTY__") {
        seats[i] = null;
      }
    }

    return { seats, warnings };
  };

  // --- Native Printing Orchestration with dataset syncing ---
  const handlePrint = (mode: "teacher" | "student") => {
    const originalView = currentViewMode;
    setCurrentViewMode(mode);
    document.body.dataset.printMode = mode;

    triggerToast(`${mode === "teacher" ? "교사용" : "학생용"} 프린트 출력을 준비하고 있습니다...`);

    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.dataset.printMode = "";
        setCurrentViewMode(originalView);
      }, 400);
    }, 200);
  };

  // Safe client-side config save notification
  const handleSaveData = () => {
    try {
      const data = {
        classTitle,
        rowCount,
        colCount,
        studentInput,
        genderPairMode,
        subdivisionMode,
        fixedSeats,
        fixedPairInput,
        distancePairInput,
        currentViewMode,
        latestSeats,
        latestRowCount,
        latestColCount
      };
      localStorage.setItem("randomSeatManagerData", JSON.stringify(data));
      setDialog({
        type: "alert",
        message: "현재 작성하신 설정과 조건 규칙이 이 웹브라우저 로컬 저장소에 성공적으로 안전 저장되었습니다!"
      });
    } catch {
      setDialog({
        type: "alert",
        message: "로컬 스토리지 한계로 영구 저장은 불가하나 현재 화면에 정상 적용 중입니다."
      });
    }
  };

  const formattedDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}. ${month}. ${day}.`;
  };

  return (
    <div className="app min-h-screen pb-12 select-none">
      {/* --- Chalkboard Premium Banner Hero Area (no-print) --- */}
      <header className="hero no-print">
        <div className="hero-left">
          <div className="chalk-icon">ABC</div>
          <div>
            <h1>Random Seat Manager</h1>
            <p className="text-sm opacity-65 font-medium">교실 내 안전하고 똑똑한 무작위 좌석 오토 배치 매니저</p>
          </div>
        </div>
        <button className="print-btn flex items-center gap-2" onClick={() => handlePrint(currentViewMode)}>
          <Printer size={16} />
          현재 화면 인쇄
        </button>
      </header>

      {/* --- Main Contents Panel Flex Grid Layout --- */}
      <main className="layout mt-6">
        {/* === Left Admin Controller Config Box (no-print) === */}
        <section className="panel no-print flex flex-col gap-5">
          <div className="border-b border-[#cdbb9d] pb-2">
            <h2 className="text-xl font-extrabold text-[#3a2f24] flex items-center gap-2">
              <Settings size={20} className="text-[#3d6651]" />
              기본 설정
            </h2>
          </div>

          {/* 1. Class Name Input */}
          <div>
            <label className="text-[#3f3328] font-bold text-sm block">학급 / 수업명</label>
            <input
              type="text"
              id="classTitle"
              placeholder="예: 2학년 3반 영어"
              value={classTitle}
              onChange={(e) => setClassTitle(e.target.value)}
              className="mt-1 font-bold"
            />
          </div>

          {/* 2. Grid rows & cols specification */}
          <div className="grid-2">
            <div>
              <label className="text-sm block">줄 수</label>
              <input
                type="number"
                min={1}
                max={20}
                value={rowCount}
                onChange={(e) => setRowCount(Math.max(1, Number(e.target.value)))}
                className="mt-1 text-center font-bold"
              />
            </div>
            <div>
              <label className="text-sm block">칸 수</label>
              <input
                type="number"
                min={1}
                max={20}
                value={colCount}
                onChange={(e) => setColCount(Math.max(1, Number(e.target.value)))}
                className="mt-1 text-center font-bold"
              />
            </div>
          </div>

          {/* 3. Text Area student inputs */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-sm mb-0">학생 명단</label>
              <span className="text-xs text-emerald-800 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-full">
                실시간 {parsedStudents.length}명
              </span>
            </div>
            <textarea
              rows={8}
              placeholder={`예:\n김하늘,여\n박도윤,남\n이서연\n최민준,남`}
              value={studentInput}
              onChange={(e) => setStudentInput(e.target.value)}
              className="font-semibold text-sm whitespace-pre-wrap leading-relaxed"
            />
            <p className="hint mt-2 text-xs leading-normal">
              성별은 <strong className="text-[#3a2f24]">남/여, 남자/여자, M/F</strong> 기입을 스마트 지원합니다. 성별 구분자 생략 시 무성별 랜덤 취급되어 안전 배치됩니다.
            </p>
          </div>

          {/* 4. Layout option toggles */}
          <div className="flex flex-col gap-2 bg-[#f9f6f0] p-3 rounded-lg border border-[#eadaa6]/60">
            <span className="text-[11px] font-bold tracking-wider text-[#5a4833] uppercase">배치 방식 및 구분선</span>
            
            {/* Exam Mode Toggle (New Option) */}
            <div className={`option-box m-0 transition-all ${examMode ? "bg-[#efe8d4]/60 border border-[#d2be92]/80 shadow-sm" : "bg-white border border-gray-200"}`}>
              <label className="check-label text-sm cursor-pointer select-none flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  checked={examMode}
                  onChange={(e) => setExamMode(e.target.checked)}
                  className="rounded text-[#3d6651] w-4.5 h-4.5"
                />
                <span className="font-extrabold text-[#3a2f24] flex items-center gap-1">
                  ✏️ 시험 대형 배치 (짝꿍 없이 혼자 앉기)
                </span>
              </label>
            </div>

            {/* Gender pairing prioritize toggle checkbox option box */}
            <div className={`option-box m-0 transition-opacity ${examMode ? "opacity-35 pointer-events-none cursor-not-allowed bg-gray-100/60" : "bg-white border border-gray-200"}`}>
              <label className={`check-label text-sm select-none ${examMode ? "pointer-events-none" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  checked={!examMode && genderPairMode}
                  disabled={examMode}
                  onChange={(e) => setGenderPairMode(e.target.checked)}
                  className="rounded text-[#3d6651]"
                />
                <span className={examMode ? "text-gray-400" : ""}>
                  남녀 짝꿍을 우선으로 교대 배치하기 {examMode && <span className="text-[10px] text-gray-400">(시험대형 적용중)</span>}
                </span>
              </label>
            </div>

            {/* Column subdivision split mode toggle checkbox option box */}
            <div className={`option-box m-0 transition-opacity ${examMode ? "opacity-100 bg-white border border-emerald-600/30" : "bg-white border border-gray-200"}`}>
              <label className={`check-label text-sm ${examMode ? "pointer-events-none" : "cursor-pointer"} select-none`}>
                <input
                  type="checkbox"
                  checked={examMode || subdivisionMode}
                  disabled={examMode}
                  onChange={(e) => setSubdivisionMode(e.target.checked)}
                  className="rounded text-[#3d6651]"
                />
                <span>
                  {examMode ? (
                    <strong className="text-emerald-800">📥 모든 책상 사이에 개별 통로 표시 (자동)</strong>
                  ) : (
                    "2명씩 분단 구분선(통로) 표시하기"
                  )}
                </span>
              </label>
            </div>
          </div>

          {/* Action Button Grid Groups */}
          <div className="flex flex-col gap-3.5 pt-2">
            <div className="button-group">
              <button className="main-btn flex items-center justify-center gap-2" onClick={handleGenerate}>
                <Sparkles size={16} />
                자리 배치하기
              </button>
              <button className="sub-btn flex items-center justify-center gap-2" onClick={handleSaveData}>
                <Save size={16} />
                설정 규칙 저장
              </button>
            </div>
            <div className="button-group">
              <button className="sub-btn flex items-center justify-center gap-2" onClick={loadExample}>
                <HelpCircle size={16} />
                예시 불러오기
              </button>
              <button className="danger-btn flex items-center justify-center gap-2" onClick={clearAllData}>
                <RotateCcw size={16} />
                초기화
              </button>
            </div>
          </div>

          {/* === Teacher Advanced Configuration Toggle Panel (no-print) === */}
          <div className="pt-2">
            <button
              onClick={() => setIsSecretOpen(!isSecretOpen)}
              className="secret-toggle full-btn text-xs font-black shadow-sm flex items-center justify-center gap-1.5"
            >
              <Lock size={13} />
              {isSecretOpen ? "교사용 고급 설정 닫기" : "교사용 고급 설정 열기"}
            </button>

            {isSecretOpen && (
              <div className="secret-panel flex flex-col gap-4 animate-fadeIn">
                <div className="border-b border-[#c5d6c8] pb-1.5">
                  <h3 className="text-sm font-black text-[#1f342b] m-0 flex items-center gap-1.5">
                    <SlidersIcon size={14} className="text-[#3d6651]" />
                    교사용 고급 제약조건 지정
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                    이 영역은 접어두면 학생들에게 시각 격리됩니다. 수업 진척 용도 이탈 시 닫고 쓰세요.
                  </p>
                </div>

                {/* 1. Seat fixation */}
                <div className="bg-[#f0f7f2] p-2.5 rounded-xl border border-dashed border-[#b6ccb9]">
                  <label className="text-xs font-extrabold text-[#112419] mb-1.5 block">1. 특정 학생 좌석 고정</label>
                  <div className="grid-3 items-center">
                    <select
                      value={fixedStudent}
                      onChange={(e) => setFixedStudent(e.target.value)}
                      className="text-xs font-bold pt-1 pb-1"
                    >
                      <option value="">학생 선택</option>
                      {parsedStudents.map((st) => (
                        <option key={st.name} value={st.name}>
                          {st.name} {st.gender ? `(${st.gender})` : ""}
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      placeholder="줄"
                      min={1}
                      max={rowCount}
                      value={fixedRow}
                      onChange={(e) => setFixedRow(e.target.value === "" ? "" : Number(e.target.value))}
                      className="text-xs text-center pt-1 pb-1 font-bold"
                    />

                    <input
                      type="number"
                      placeholder="칸"
                      min={1}
                      max={colCount}
                      value={fixedCol}
                      onChange={(e) => setFixedCol(e.target.value === "" ? "" : Number(e.target.value))}
                      className="text-xs text-center pt-1 pb-1 font-bold"
                    />
                  </div>
                  <button
                    onClick={addFixedSeat}
                    className="full-btn text-xs bg-[#3d6651] text-white font-extrabold mt-2 py-1.5 rounded-lg hover:bg-[#2e503f]"
                  >
                    <Plus size={12} className="inline mr-1" />
                    지정 고정석 추가
                  </button>

                  {/* Render Fixed seat active tags list */}
                  {fixedSeats.length > 0 ? (
                    <div className="tag-list mt-2">
                      {fixedSeats.map((item, idx) => (
                        <span key={idx} className="tag text-xs flex items-center gap-1.5 px-2 py-1 bg-[#dfc7a4] rounded-lg">
                          <span>{item.studentName} → {item.row}줄 {item.col}칸</span>
                          <button
                            onClick={() => removeFixedSeat(idx)}
                            className="bg-transparent hover:text-black font-black p-0 border-none inline-flex items-center text-xs"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="hint text-[11px] mb-0 mt-2 text-gray-500 block italic">아직 고정 추가된 좌석 예약자가 없습니다.</p>
                  )}
                </div>

                {/* 2. Mandatory fixed adjacent pair */}
                <div>
                  <label className="text-xs font-extrabold text-[#112419] mb-1 block">2. 최우선 짝꿍 고정 설정</label>
                  <p className="text-[10px] text-gray-500 m-0 mb-1.5 leading-normal">
                    한 줄에 무조건 한 쌍씩 학생 이름을 기입하십시오. (쉼표 , 또는 하이픈 - 혹은 공백 분리)
                  </p>
                  <textarea
                    rows={2}
                    placeholder="예: 김하늘, 박도윤&#10;이서연, 최민준"
                    value={fixedPairInput}
                    onChange={(e) => setFixedPairInput(e.target.value)}
                    className="font-semibold text-xs leading-5"
                  />
                </div>

                {/* 3. Distance separate students */}
                <div>
                  <label className="text-[#112419] text-xs font-extrabold mb-1 block">3. 거리두기 경계 학생 지정</label>
                  <p className="text-[10px] text-gray-500 m-0 mb-1.5 leading-normal">
                    한 행에 이름을 여러 명 입력 시 이들은 상하좌우 및 대각선 범위에 이웃하지 않도록 강력 이격됩니다.
                  </p>
                  <textarea
                    rows={2}
                    placeholder="예: 정다은, 오지호&#10;한유진, 문시우"
                    value={distancePairInput}
                    onChange={(e) => setDistancePairInput(e.target.value)}
                    className="font-semibold text-xs leading-5"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* === Right Side Presentation Results Desk Area (Print-aware) === */}
        <section className="result-area flex flex-col gap-4">
          <div className="result-header">
            <div>
              <h2 className="text-xl font-black text-[#1f342b]">
                {classTitle ? `${classTitle} 자리 배치표` : "자리 배치 결과"}
              </h2>
              <p id="dateInfo" className="text-sm text-gray-500 mt-1 flex items-center gap-1">
                <Calendar size={14} />
                {hasGenerated
                  ? `배치 생성일: ${formattedDate(new Date())} / 차회 변경 권장일: ${formattedDate(
                      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
                    )}`
                  : "선택 및 제약조건 수립 후 하단 ‘자리 배치하기’를 실행해 주세요."}
              </p>
              <div className="view-info text-sm font-extrabold text-[#3d6651] mt-1 flex items-center gap-1.5">
                <Eye size={14} />
                <span>현재 화면 보기 시점: {currentViewMode === "teacher" ? "교사용 시점" : "학생용 시점"}</span>
              </div>
            </div>
            <div className="count-badge font-bold flex flex-col items-center justify-center p-2 rounded-xl">
              <span className="text-xs text-gray-500 font-extrabold leading-none">탑승 인원</span>
              <span className="text-base font-black text-[#1f342b] mt-1">{parsedStudents.length}명</span>
            </div>
          </div>

          {/* View Toolbar Selector Buttons (no-print) */}
          <div className="view-toolbar no-print flex gap-2">
            <button
              onClick={() => setCurrentViewMode("teacher")}
              className={`view-btn flex-1 text-xs py-2 px-3 rounded-lg font-black transition-colors ${
                currentViewMode === "teacher" ? "active bg-[#1f342b] text-white" : "bg-white text-[#1f342b] border"
              }`}
            >
              교사 시점 보기
            </button>
            <button
              onClick={() => setCurrentViewMode("student")}
              className={`view-btn flex-1 text-xs py-2 px-3 rounded-lg font-black transition-colors ${
                currentViewMode === "student" ? "active bg-[#1f342b] text-white" : "bg-white text-[#1f342b] border"
              }`}
            >
              학생 시점 보기
            </button>
            <button
              onClick={() => handlePrint("teacher")}
              className="print-view-btn text-xs py-2 px-3 rounded-lg font-black flex items-center justify-center gap-1 bg-[#fff6d7] text-[#6f4e24] hover:bg-[#ffe3aa]"
            >
              <Printer size={12} />
              교사용 인쇄
            </button>
            <button
              onClick={() => handlePrint("student")}
              className="print-view-btn text-xs py-2 px-3 rounded-lg font-black flex items-center justify-center gap-1 bg-[#fff6d7] text-[#6f4e24] hover:bg-[#ffe3aa]"
            >
              <Printer size={12} />
              학생용 인쇄
            </button>
          </div>

          {/* Seat Grid Layout Sandbox Frame */}
          <div className="bg-[#fffdf5] border border-[#e3d6bd] rounded-2xl p-5 shadow-inner relative flex flex-col items-center">
            {/* Front blackboard/Desk marker indicator banner */}
            <div className="front-board select-none leading-none flex items-center justify-center py-2 bg-[#1f342b] text-[#f7f4df] border-4 border-[#8f623b] rounded-xl w-3/4 mb-6">
              <span className="font-black text-sm tracking-widest px-4 pb-0.5 border-b-2 border-[#f7f4df]">
                칠 판  /  교 탁
              </span>
            </div>

            {hasGenerated && latestSeats.length > 0 ? (
              <div className="flex flex-col gap-3.5 items-center w-full overflow-x-auto py-2">
                {Array.from({ length: latestRowCount }).map((_, rIdx) => {
                  const r = rIdx + 1;
                  return (
                    <div key={rIdx} className="flex gap-3 justify-center items-center w-full">
                      {Array.from({ length: latestColCount }).map((_, cIdx) => {
                        const c = cIdx + 1;
                        const idx = rIdx * latestColCount + cIdx;
                        const student = latestSeats[idx];
                        const isAisle = latestExamMode ? (c !== latestColCount) : (subdivisionMode && (c % 2 === 0) && (c !== latestColCount));

                        let genderClass = "gender-unknown";
                        if (student) {
                          if (student.gender === "남") genderClass = "gender-male";
                          else if (student.gender === "여") genderClass = "gender-female";
                        }

                        return (
                          <React.Fragment key={idx}>
                            <div
                              className={`seat ${student ? genderClass : "empty"} transition-all duration-300 transform hover:scale-105`}
                            >
                              <div className="seat-name truncate max-w-[95px] px-1 font-bold">
                                {student ? student.name : "빈자리"}
                              </div>
                              
                              <div className="seat-meta teacher-only-in-seat font-semibold text-[10px] text-gray-500">
                                {r}줄 {c}칸 {student && student.gender ? `· ${student.gender}` : ""}
                              </div>

                              {student && (student.fixed || student.fixedPair || latestDistanceNames.has(student.name)) && (
                                <div className="seat-badges teacher-only-in-seat mt-1 gap-1 flex flex-wrap justify-center">
                                  {student.fixed && (
                                    <span className="seat-badge badge-fixed scale-90 px-1 text-[9px]">자리고정</span>
                                  )}
                                  {student.fixedPair && (
                                    <span className="seat-badge badge-pair scale-90 px-1 text-[9px]">짝고정</span>
                                  )}
                                  {latestDistanceNames.has(student.name) && (
                                    <span className="seat-badge badge-distance scale-90 px-1 text-[9px]">거리두기</span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* subdivision visual aisle between groups of 2 */}
                            {isAisle && (
                              <div
                                className="w-5 h-16 no-print flex items-center justify-center select-none"
                                style={{ minWidth: "20px" }}
                              >
                                <span className="text-[9.5px] font-black text-[#8c7456] bg-[#efdfc6] py-1.5 px-0.5 rounded border border-dashed border-[#cdbb9d] [writing-mode:vertical-lr] tracking-widest text-center">
                                  통로
                                </span>
                              </div>
                            )}
                            {isAisle && (
                              <div className="hidden print:block" style={{ width: "24px", minWidth: "24px" }} />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-12 text-center text-gray-400 gap-2 border-2 border-dashed border-[#cdbb9d] rounded-xl w-full min-h-[300px]">
                <School size={48} className="text-[#c1b5a0]" />
                <p className="font-extrabold m-0 text-gray-700">배치된 자리표가 없습니다.</p>
                <p className="text-xs m-0 text-gray-400">좌측 제어판에서 명단 기입 및 조건을 맞추신 후<br />[자리 배치하기] 단추를 누르면 이 바둑판에 활성화됩니다.</p>
              </div>
            )}
          </div>

          {/* Warning System Feedback Log Console (no-print) */}
          {hasGenerated && warnings.length > 0 && (
            <div className="warning-box no-print animate-fadeIn">
              <strong className="flex items-center gap-1.5 text-amber-800 font-extrabold">
                <AlertTriangle size={15} />
                자리 배치 조건 검토 로그
              </strong>
              <ul className="list-disc pl-5 m-0 mt-1.5 text-xs text-amber-900 leading-relaxed font-semibold">
                {warnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>

      {/* --- Premium Handcrafted Overlay Modal System for Alerts and Confirmations --- */}
      {dialog && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-[9999] animate-fadeIn p-4">
          <div className="bg-[#fffdf5] border-4 border-[#b88452] rounded-2xl max-w-sm w-full p-6 shadow-2xl animate-scaleIn">
            <h3 className="text-[#3a2f24] font-black text-lg mb-2 flex items-center gap-1.5">
              <AlertTriangle className="text-amber-600" size={20} />
              {dialog.type === "confirm" ? "동의 및 확인" : "알 림"}
            </h3>
            <p className="text-gray-700 text-sm m-0 leading-relaxed font-medium mb-5 whitespace-pre-line">
              {dialog.message}
            </p>
            <div className="flex justify-end gap-2.5">
              {dialog.type === "confirm" && (
                <button
                  onClick={() => setDialog(null)}
                  className="px-4 py-2 border border-[#ead8a4] hover:bg-gray-100/50 rounded-xl text-xs font-extrabold text-gray-500"
                >
                  취소
                </button>
              )}
              <button
                onClick={() => {
                  if (dialog.onConfirm) {
                    dialog.onConfirm();
                  }
                  setDialog(null);
                }}
                className="px-5 py-2 bg-[#1f342b] hover:bg-[#2e503f] text-white rounded-xl text-xs font-black"
              >
                {dialog.type === "confirm" ? "확인 및 실행" : "확인"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- Mini Toast Popup Notification system --- */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#284437] text-[#f7f4df] font-black py-2.5 px-5 rounded-2xl text-xs shadow-xl flex items-center gap-1.5 border-2 border-white/20 select-none pointer-events-none z-[9999] animate-slideUp">
          <Check size={14} className="text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

// Custom simple slider icon
function SlidersIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={props.size || "24"}
      height={props.size || "24"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={props.className}
      {...props}
    >
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="2" y1="14" x2="6" y2="14" />
      <line x1="10" y1="8" x2="14" y2="8" />
      <line x1="18" y1="16" x2="22" y2="16" />
    </svg>
  );
}
