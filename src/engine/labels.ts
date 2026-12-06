/** Nomes em português para os rótulos mais comuns do classificador do Vision. */
const PT: Record<string, string> = {
  adult: 'pessoa', people: 'pessoas', person: 'pessoa', child: 'criança', baby: 'bebê', crowd: 'multidão',
  portrait: 'retrato', selfie: 'selfie', face: 'rosto', hand: 'mão', feet: 'pés',
  dog: 'cachorro', puppy: 'filhote', cat: 'gato', kitten: 'gatinho', bird: 'pássaro', horse: 'cavalo',
  cow: 'vaca', fish: 'peixe', butterfly: 'borboleta', insect: 'inseto', animal: 'animal', pet: 'pet',
  tree: 'árvore', palm_tree: 'palmeira', plant: 'planta', flower: 'flor', rose: 'rosa', sunflower: 'girassol',
  leaf: 'folha', grass: 'grama', forest: 'floresta', garden: 'jardim', cactus: 'cacto', foliage: 'folhagem',
  sky: 'céu', cloudy: 'céu nublado', sunset_sunrise: 'pôr do sol', sun: 'sol', moon: 'lua', night_sky: 'céu noturno',
  rainbow: 'arco-íris', fireworks: 'fogos de artifício', snow: 'neve', fog: 'neblina',
  beach: 'praia', sand: 'areia', ocean: 'mar', sea: 'mar', water: 'água', water_body: 'água', lake: 'lago',
  river: 'rio', waterfall: 'cachoeira', pool: 'piscina', mountain: 'montanha', hill: 'colina', rocks: 'pedras',
  cliff: 'penhasco', desert: 'deserto', field: 'campo', land: 'paisagem', canyon: 'cânion', island: 'ilha',
  building: 'prédio', skyscraper: 'arranha-céu', structure: 'estrutura', house: 'casa', architecture: 'arquitetura',
  tower: 'torre', bridge: 'ponte', church: 'igreja', castle: 'castelo', monument: 'monumento', statue: 'estátua',
  sculpture: 'escultura', fountain: 'fonte', window: 'janela', door: 'porta', wall: 'parede', fence: 'cerca',
  stairs: 'escada', street: 'rua', road: 'estrada', sidewalk: 'calçada', city: 'cidade', cityscape: 'cidade',
  facade: 'fachada', balcony: 'sacada', roof: 'telhado', arch: 'arco', column: 'coluna', lighthouse: 'farol',
  car: 'carro', vehicle: 'veículo', bicycle: 'bicicleta', motorcycle: 'moto', bus: 'ônibus', train: 'trem',
  boat: 'barco', ship: 'navio', airplane: 'avião', truck: 'caminhão',
  food: 'comida', dessert: 'sobremesa', cake: 'bolo', bread: 'pão', fruit: 'fruta', vegetable: 'verdura',
  pizza: 'pizza', burger: 'hambúrguer', sandwich: 'sanduíche', salad: 'salada', coffee: 'café', drink: 'bebida',
  wine: 'vinho', beer: 'cerveja', cocktail: 'drinque', ice_cream: 'sorvete', meal: 'prato', sushi: 'sushi',
  table: 'mesa', chair: 'cadeira', sofa: 'sofá', bed: 'cama', furniture: 'móvel', lamp: 'luminária',
  kitchen: 'cozinha', room: 'ambiente', interior_room: 'ambiente', bathroom: 'banheiro', bedroom: 'quarto',
  television: 'TV', tv: 'TV', monitor: 'monitor', display: 'tela', projector: 'projetor', fan: 'ventilador',
  mirror: 'espelho', hookah: 'narguilé', shelf: 'estante', curtain: 'cortina', television_screen: 'TV',
  book: 'livro', document: 'documento', computer: 'computador', screen: 'tela', screenshot: 'tela',
  painting: 'pintura', art: 'arte', drawing: 'desenho', graffiti: 'grafite', sign: 'placa', text: 'texto',
  shoes: 'sapatos', clothing: 'roupa', dress: 'vestido', hat: 'chapéu', bag: 'bolsa', jewelry: 'joia',
  toy: 'brinquedo', ball: 'bola', guitar: 'violão', musical_instrument: 'instrumento', candle: 'vela',
  sport: 'esporte', concert: 'show', wedding: 'casamento', party: 'festa',
};

/** Rótulos amplos demais: só aparecem se não houver nada mais específico. */
const GENERIC = new Set([
  'outdoor', 'indoor', 'structure', 'material', 'land', 'liquid', 'water_body', 'sky', 'plant', 'people',
  'adult', 'wood_processed', 'textile', 'conveyance', 'vehicle', 'animal', 'food', 'interior_room', 'room',
]);

export function translateLabel(id: string): string {
  return PT[id] ?? id.replace(/_/g, ' ');
}

const PEOPLE = new Set(['people', 'person', 'adult', 'child', 'baby', 'crowd', 'portrait', 'selfie', 'face']);
const ANIMALS = new Set([
  'dog', 'puppy', 'cat', 'kitten', 'bird', 'horse', 'cow', 'fish', 'butterfly', 'insect', 'animal', 'pet',
]);
/** Pessoa fazendo algo: o objeto vira o nome da pessoa ("leitor" em vez de "livro"). */
const ACTIVITY: Record<string, string> = {
  book: 'leitor', bicycle: 'ciclista', guitar: 'músico', musical_instrument: 'músico', ball: 'jogador',
};
/** Rótulos de pessoa mais específicos que "pessoa". */
const PERSON_SPECIFIC = ['baby', 'child'];

export type SubjectKind = 'person' | 'animal' | 'object' | 'light';

/** Plural simples para nomes de assunto ("cachorro" vira "cachorros", "leitor" vira "leitores"). */
export function plural(word: string): string {
  if (/[aeiouáéíóú]$/i.test(word)) return `${word}s`;
  if (/[rz]$/i.test(word)) return `${word}es`;
  if (/m$/i.test(word)) return `${word.slice(0, -1)}ns`;
  return word;
}

/** Junta os rótulos vistos durante a leitura da cena. Pessoa ganha de animal, que ganha de objeto. */
export class LabelVote {
  private scores = new Map<string, number>();
  private kinds = new Map<SubjectKind, number>();
  private count = 0;

  add(labels: { id: string; confidence: number }[] | undefined) {
    for (const l of labels ?? []) {
      this.scores.set(l.id, (this.scores.get(l.id) ?? 0) + l.confidence);
    }
  }

  /** O que o detector viu como assunto principal nesta análise, e quantos. */
  addKind(kind: SubjectKind | null, count = 1) {
    if (!kind) return;
    this.kinds.set(kind, (this.kinds.get(kind) ?? 0) + 1);
    if (kind === 'person' || kind === 'animal') this.count = Math.max(this.count, count);
  }

  clear() {
    this.scores.clear();
    this.kinds.clear();
    this.count = 0;
  }

  /** O rótulo mais importante, em português, ou null. */
  best(): string | null {
    const sorted = [...this.scores.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.length > 0 ? sorted[0][1] : 0;
    const voted = (ids: Set<string> | string[]) =>
      sorted.filter(([id, score]) => (Array.isArray(ids) ? ids.includes(id) : ids.has(id)) && score >= 0.25 * top);
    const seen = (k: SubjectKind) => (this.kinds.get(k) ?? 0) > 0;
    const many = (word: string) => (this.count >= 2 ? plural(word) : word);

    if (seen('person') || voted(PEOPLE).length > 0) {
      const act = sorted.find(([id, score]) => ACTIVITY[id] && score >= 0.15 * top);
      if (act) return many(ACTIVITY[act[0]]);
      const specific = PERSON_SPECIFIC.find((id) => this.scores.has(id));
      return many(specific ? translateLabel(specific) : 'pessoa');
    }
    if (seen('animal') || voted(ANIMALS).length > 0) {
      const animal = voted(ANIMALS).find(([id]) => id !== 'animal' && id !== 'pet');
      return many(animal ? translateLabel(animal[0]) : 'animal');
    }
    if (sorted.length === 0) return null;
    const specific = sorted.find(([id, score]) => !GENERIC.has(id) && score >= 0.25 * top);
    return translateLabel((specific ?? sorted[0])[0]);
  }
}
