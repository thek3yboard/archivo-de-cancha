import type { Team } from '../types';

const subdivisions: Record<string, string> = { Inglaterra: 'gb-eng', Gales: 'gb-wls', Escocia: 'gb-sct' };

export function TeamFlag({ team }: { team: Team }) {
  const code = subdivisions[team.name] ?? (/^\p{Regional_Indicator}{2}$/u.test(team.flag)
    ? [...team.flag].map(letter => String.fromCharCode((letter.codePointAt(0) ?? 0) - 0x1f1e6 + 97)).join('')
    : '');
  return code ? <img className="flag-image" alt="" src={import.meta.env.BASE_URL + 'flags/' + code + '.png'} />
    : <span className="flag-fallback" aria-hidden="true">{team.name.slice(0, 3).toUpperCase()}</span>;
}
