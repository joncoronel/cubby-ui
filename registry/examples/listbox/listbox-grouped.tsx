import {
  Listbox,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxItem,
  ListboxLabel,
  ListboxList,
} from "@/registry/default/listbox/listbox";

const teams = [
  {
    name: "Engineering",
    members: [
      { id: "user-1", name: "Alex Morgan" },
      { id: "user-2", name: "Sam Taylor" },
      { id: "user-3", name: "Jamie Wilson" },
    ],
  },
  {
    name: "Design",
    members: [
      { id: "user-4", name: "Robin Chen" },
      { id: "user-5", name: "Casey Brown" },
      { id: "user-6", name: "Charlie Davis" },
    ],
  },
];

export default function ListboxGrouped() {
  return (
    <Listbox defaultValue="user-2">
      <div className="grid w-64 gap-2">
        <ListboxLabel>Assign to</ListboxLabel>
        <ListboxList className="max-h-72">
          {teams.map((team) => (
            <ListboxGroup key={team.name}>
              <ListboxGroupLabel>{team.name}</ListboxGroupLabel>
              {team.members.map((member) => (
                <ListboxItem key={member.id} value={member.id}>
                  {member.name}
                </ListboxItem>
              ))}
            </ListboxGroup>
          ))}
        </ListboxList>
      </div>
    </Listbox>
  );
}
