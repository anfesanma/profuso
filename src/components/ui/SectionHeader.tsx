interface SectionHeaderProps {
  title: string;
  lead?: string;
}

export default function SectionHeader({ title, lead }: SectionHeaderProps) {
  return (
    <div className="vx-head" data-animate>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}
