import { CompanyCard, SectorTile } from "@/design/ui-blocks";
import { Grid } from "@/design/ui";
import { COMPANIES, deals, SECTORS } from "./data";
import { Group, Specimen } from "./specimen";

export function Cards() {
  return (
    <Group id="cards" index="05" title="Cards">
      <Specimen name="SectorTile · opens the sector">
        <Grid min="sm">
          {SECTORS.map((s, i) => (
            <SectorTile key={s.name} name={s.name} companies={s.companies} capital={s.capital} delta={s.delta} deals={deals(i * 7 + 3)} href={`#${s.name.toLowerCase()}`} />
          ))}
        </Grid>
      </Specimen>
      <Specimen name="CompanyCard">
        <Grid min="sm">
          {COMPANIES.slice(0, 4).map((c) => (
            <CompanyCard key={c.id} c={c} />
          ))}
        </Grid>
      </Specimen>
    </Group>
  );
}
