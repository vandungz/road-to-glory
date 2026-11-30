// ============================================================
// FICTIONAL NAME POOLS BY NATIONALITY
// ============================================================

import { visualRandomInt as resolveRandomInt } from "./visual-random";

const FIRST_NAMES: Record<string, string[]> = {
  Vietnam: [
    "Minh Anh", "Quang Huy", "Đức Anh", "Tuấn Anh", "Hoàng Nam", "Gia Bảo", "Minh Quân", "Đức Minh", "Quốc Bảo", "Thanh Sơn",
    "Văn An", "Văn Bình", "Văn Dũng", "Văn Đức", "Văn Hải", "Văn Hậu", "Văn Hiếu", "Văn Hoàng", "Văn Hùng", "Văn Khang",
    "Văn Khánh", "Văn Kiên", "Văn Long", "Văn Minh", "Văn Nam", "Văn Phong", "Văn Phúc", "Văn Quân", "Văn Sơn", "Văn Tài",
    "Văn Thành", "Văn Thắng", "Văn Thiện", "Văn Tiến", "Văn Toàn", "Văn Trung", "Văn Trường", "Văn Tuấn", "Văn Việt", "Văn Vũ",
    "Công Phúc", "Công Thành", "Đình Duy", "Đình Khải", "Đức Huy", "Đức Phát", "Duy Khang", "Duy Mạnh", "Gia Hưng", "Gia Khánh",
    "Hải Đăng", "Hữu Đạt", "Hữu Nghĩa", "Minh Khoa", "Minh Triết", "Ngọc Tân", "Quang Minh", "Quốc Việt", "Thanh Tùng", "Xuân Bách",
  ],
  England: ["Harry", "John", "Jack", "George", "James", "Thomas", "Charlie", "Oliver", "William", "Daniel"],
  France: ["Pierre", "Jean", "Lucas", "Hugo", "Antoine", "Clément", "Mathieu", "Théo", "Nicolas", "Alexandre"],
  Spain: ["Diego", "Carlos", "Javier", "Álvaro", "Sergio", "Manuel", "Alejandro", "Pablo", "Mateo", "Adrián"],
  Germany: ["Lukas", "Felix", "Maximilian", "Jonas", "Leon", "Tobias", "Alexander", "Philipp", "Simon", "Sebastian"],
  Italy: ["Lorenzo", "Francesco", "Alessandro", "Leonardo", "Mattia", "Andrea", "Gabriele", "Riccardo", "Tommaso", "Giuseppe"],
  Brazil: ["Thiago", "Lucas", "Gabriel", "Mateus", "Felipe", "Bruno", "Rafael", "Rodrigo", "Diego", "Gustavo"],
  Argentina: ["Lautaro", "Joaquín", "Mateo", "Santiago", "Ignacio", "Nicolás", "Julián", "Bautista", "Valentín", "Tomas"],
  Portugal: ["João", "Gonçalo", "Diogo", "Duarte", "Afonso", "Rodrigo", "Martim", "Francisco", "Miguel", "Pedro"],
  Netherlands: ["Sven", "Luuk", "Daan", "Thijs", "Milan", "Bram", "Sem", "Stijn", "Jesse", "Lars"],
};

const LAST_NAMES: Record<string, string[]> = {
  Vietnam: ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Đinh", "Trương", "Võ", "Đoàn", "Mai"],
  England: ["Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Robinson", "Wright"],
  France: ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau"],
  Spain: ["García", "Fernández", "González", "Rodríguez", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Díaz"],
  Germany: ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann"],
  Italy: ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco"],
  Brazil: ["Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira", "Lima", "Gomes"],
  Argentina: ["González", "Rodríguez", "López", "Gómez", "Fernández", "Díaz", "Álvarez", "Pérez", "Romero", "Sánchez"],
  Portugal: ["Silva", "Santos", "Ferreira", "Pereira", "Oliveira", "Costa", "Rodrigues", "Martins", "Jesus", "Pinto"],
  Netherlands: ["de Jong", "de Vries", "van de Berg", "van Dijk", "Bakker", "Janssen", "Visser", "Smit", "Meijer", "Bos"],
};

/**
 * Sinh một cái tên hư cấu (first + last name) ngẫu nhiên theo quốc gia.
 */
export function generateFictionalName(nationality: string): string {
  const firsts = FIRST_NAMES[nationality] ?? FIRST_NAMES["England"];
  const lasts = LAST_NAMES[nationality] ?? LAST_NAMES["England"];

  const randomFirst = firsts[resolveRandomInt(0, firsts.length - 1)];
  const randomLast = lasts[resolveRandomInt(0, lasts.length - 1)];

  return nationality === "Vietnam" ? `${randomLast} ${randomFirst}` : `${randomFirst} ${randomLast}`;
}
